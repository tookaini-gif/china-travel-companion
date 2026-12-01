import unittest
from unittest.mock import patch
from types import SimpleNamespace
from backend.chat import ChatState,Turn,turn,MerchantReply,merchant_reply,AssistantRequest,assist

class ChatTests(unittest.TestCase):
    def send(self,text,state=None):
        return turn(Turn(text=text,state=ChatState.model_validate(state or {}),language='zh'))
    def test_one_instruction_fills_real_constraints_without_default_cap(self):
        r=self.send('我在上海想吃素食午餐，对花生过敏，预算100元，45分钟，2人，可以用支付宝。')
        s=r['state'];self.assertEqual(r['mode'],'food_search');self.assertEqual(s['scenario'],'food');self.assertEqual(s['budget'],100)
        self.assertEqual(s['time_limit'],45);self.assertEqual(s['guests'],2);self.assertEqual(s['city'],'上海')
        self.assertIn('peanut',s['allergies']);self.assertIn('vegetarian',s['dietary']);self.assertEqual(s['payments'],['alipay'])
    def test_missing_information_is_asked_not_guessed(self):
        r=self.send('我想吃午饭');self.assertEqual(r['state']['awaiting'],'city');self.assertIsNone(r['state']['budget'])
        r=self.send('上海',r['state']);self.assertEqual(r['mode'],'food_search');self.assertIsNone(r['state']['budget'])
        r=self.send('预算80元',r['state']);self.assertEqual(r['state']['budget'],80)
    def test_correction_explicitly_changes_budget(self):
        r=self.send('我在上海想吃素食，花生过敏，预算60元，45分钟，1人，支付宝')
        r=self.send('预算改成80元',r['state']);self.assertEqual(r['state']['budget'],80)
    def test_route_extraction_asks_to_confirm_places(self):
        r=self.send('我在上海人民广场，想去东方明珠怎么走？')
        self.assertTrue(r['ready']);self.assertEqual(r['state']['city'],'上海')
        self.assertIn('人民广场',r['state']['origin']);self.assertEqual(r['state']['destination'],'东方明珠')
    def test_cash_balance_must_be_known(self):
        r=self.send('上海午餐 60元 45分钟 1人 没有过敏 没有忌口 支付宝和现金')
        self.assertFalse(r['ready']);self.assertEqual(r['mode'],'food_search');self.assertIsNone(r['state']['cash'])
        r=self.send('cash 30 yuan',r['state']);self.assertEqual(r['state']['budget'],60);self.assertEqual(r['state']['cash'],30)
    def test_no_false_supported_hotel(self):
        r=self.send('帮我订上海酒店');self.assertFalse(r['ready']);self.assertTrue(r['state']['unsupported'])
    def test_passport_and_accessibility_are_extracted(self):
        r=self.send('我在上海人民广场，坐轮椅去东方明珠，45分钟，预算10元')
        self.assertTrue(r['state']['step_free']);self.assertEqual(r['state']['time_limit'],45)
        self.assertEqual(r['state']['budget'],10)
        r=self.send('我持外国护照买门票，80元，50分钟，1人，支付宝')
        self.assertFalse(r['ready']);self.assertTrue(r['state']['passport']);self.assertIsNone(r['state']['awaiting'])
    def test_spelled_out_group_size(self):
        r=self.send("There are four of us near People's Square. We have 300 RMB in total and only 45 minutes for lunch. Two of us don't eat pork.")
        self.assertEqual(r['state']['guests'],4)
        self.assertEqual(r['state']['budget'],300)
        self.assertEqual(r['state']['time_limit'],45)
        self.assertIn('no_pork',r['state']['dietary'])
    def test_ticket_question_gives_help_without_unrelated_interrogation(self):
        r=self.send('I want to visit the Shanghai Tower tomorrow afternoon. I have a foreign passport, and my ticket budget is 200 RMB. Please help me figure out what I need to check before buying a ticket.')
        self.assertEqual(r['state']['scenario'],'ticket')
        self.assertIsNone(r['state']['awaiting'])
        self.assertIn('shanghaitower.com',r['message_en'])
        self.assertIn('cannot see live prices',r['message_en'])
        self.assertEqual(r['source_checked'],'2026-12-01')
    def test_switch_away_from_unfinished_task(self):
        a=self.send('I want lunch and I am allergic to peanuts')
        self.assertEqual(a['state']['awaiting'],'city')
        b=self.send('I want Shanghai Tower tickets with a budget of 200 RMB',a['state'])
        self.assertTrue(b['switched']);self.assertEqual(b['state']['scenario'],'ticket')
        self.assertIsNone(b['state']['awaiting']);self.assertEqual(b['state']['budget'],200)
        self.assertIn('peanut',b['state']['allergies'])
    def test_switch_back_without_inheriting_task_budget(self):
        a=self.send('I want Shanghai Tower tickets with a budget of 200 RMB')
        b=self.send('Find me a restaurant for dinner in Beijing',a['state'])
        self.assertTrue(b['switched']);self.assertEqual(b['state']['scenario'],'food')
        self.assertIsNone(b['state']['budget']);self.assertEqual(b['state']['city'],'北京')
    def test_followup_does_not_switch_task(self):
        a=self.send('I want lunch')
        b=self.send('Shanghai',a['state'])
        self.assertFalse(b['switched']);self.assertEqual(b['state']['city'],'上海')
    def test_cash_balance_not_mistaken_for_budget(self):
        r=self.send('I want dinner in Shanghai. My budget is 100 RMB and I have 60 RMB in cash.')
        self.assertEqual(r['state']['budget'],100);self.assertEqual(r['state']['cash'],60)

    def test_reported_dish_price_does_not_change_budget(self):
        a=self.send('I’m in Shanghai near the Bund. Find me dinner. My budget is 80 RMB, I’m vegetarian, and I’m allergic to peanuts.')
        self.assertEqual(a['state']['near'],'外滩')
        result=merchant_reply(MerchantReply(text='我确定没有花生，煎蘑菇38元，你要点吗？',state=ChatState.model_validate(a['state']),place='餐厅'))
        self.assertTrue(result['recognized']);self.assertEqual(result['price'],38)
        self.assertEqual(result['dish'],'煎蘑菇');self.assertIn('CNY 80',result['message_en'])
        self.assertIn('cross-contact',result['message_en']);self.assertIn('not ordered',result['message_en'])
        self.assertEqual(a['state']['budget'],80)
        b=self.send('煎蘑菇38元',a['state']);self.assertEqual(b['state']['budget'],80)
    def test_shared_equipment_is_not_described_as_safe(self):
        state=ChatState(scenario='food',budget=80,allergies=['peanut'],allergy_known=True)
        r=merchant_reply(MerchantReply(text='没有花生，但是共用锅具',state=state,place='餐厅'))
        self.assertIn('do not treat this as safe',r['message_en'])
    def test_price_first_staff_reply_translates_dish(self):
        state=ChatState(scenario='food',budget=80,allergies=['peanut'],allergy_known=True,dietary=['vegetarian'])
        r=merchant_reply(MerchantReply(text='38一份煎蘑菇',state=state,place='餐厅'))
        self.assertTrue(r['recognized']);self.assertEqual(r['price'],38);self.assertEqual(r['dish'],'煎蘑菇')
        self.assertIn('pan-fried mushrooms',r['message_en']);self.assertIn('CNY 80',r['message_en'])
    def test_multiple_dishes_are_preserved_with_hypothetical_total(self):
        state=ChatState(scenario='food',budget=80,allergies=['peanut'],allergy_known=True,dietary=['vegetarian'])
        r=merchant_reply(MerchantReply(text='清炒白菜18元，煎蘑菇30元，没有花生，你看可以吗？',state=state,place='餐厅'))
        self.assertEqual([(x['name'],x['price']) for x in r['items']],[('清炒白菜',18),('煎蘑菇',30)])
        self.assertIn('CNY 48',r['message_en']);self.assertIn('not selected quantities',r['message_en'])
    def test_reported_no_sharing_does_not_repeat_the_question(self):
        state=ChatState(scenario='food',budget=80,allergies=['peanut'],allergy_known=True,dietary=['vegetarian'])
        r=merchant_reply(MerchantReply(text='不会与花生共用，放心，一切都没问题。',state=state,place='餐厅'))
        self.assertEqual(r['cross_contact'],'reported_not_shared');self.assertIsNone(r['card'])
        self.assertIn('not an independent safety verification',r['message_en'])
        self.assertNotIn('Please check cross-contact',r['message_en'])
    def test_over_budget_staff_quote(self):
        state=ChatState(scenario='food',budget=80)
        r=merchant_reply(MerchantReply(text='这个菜100元，你要点吗？',state=state,place='餐厅'))
        self.assertIn('exceeds',r['message_en']);self.assertNotIn('within your total budget',r['message_en'])
    def test_new_request_is_not_interpreted_as_staff_reply(self):
        r=merchant_reply(MerchantReply(text='I want Shanghai Tower tickets',state=ChatState(scenario='food',budget=80),place='餐厅'))
        self.assertFalse(r['recognized'])
    def test_curly_apostrophe_no_pork_and_landmark_are_preserved(self):
        r=self.send('There are four of us near People’s Square. We have 300 RMB in total and only 45 minutes for lunch. Two of us don’t eat pork. What are our options?')
        self.assertEqual(r['state']['near'],'人民广场');self.assertEqual(r['state']['guests'],4)
        self.assertEqual(r['state']['pork_free_guests'],2);self.assertIn('no_pork',r['state']['dietary'])
        r=self.send('shanghai',r['state']);self.assertEqual(r['mode'],'food_search')
        self.assertEqual(r['state']['pork_free_guests'],2);self.assertEqual(r['state']['budget'],300)
        r=self.send('pork cannot eat',r['state']);self.assertFalse(r['ready']);self.assertIsNone(r['state']['awaiting'])
        self.assertIn('no_pork',r['state']['dietary'])
    def test_pork_staff_reply_and_price_per_portion(self):
        state=ChatState(scenario='food',budget=300,time_limit=45,guests=4,dietary=['no_pork'],diet_known=True,pork_free_guests=2)
        r=merchant_reply(MerchantReply(text='你好，有猪肉，价格是30一份',state=state,place='餐厅'))
        self.assertTrue(r['recognized']);self.assertEqual(r['price'],30)
        self.assertIn('mentions pork',r['message_en']);self.assertIn('unclear',r['message_en'])
        self.assertIn('CNY 120',r['message_en']);self.assertIn('hypothetical',r['message_en'])
        self.assertIn('2 of us',r['card']['en']);self.assertIn('汤底',r['card']['zh'])
        self.assertIn('not ordered',r['message_en'])
    @patch('backend.config.settings')
    @patch('openai.OpenAI')
    def test_model_assist_returns_answer_without_mutating_constraints(self,client,settings):
        settings.return_value={'LLM_API_KEY':'test-only','LLM_BASE_URL':'https://example.invalid','LLM_MODEL':'test-model'}
        client.return_value.chat.completions.create.return_value=SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content='{"answer_en":"The staff mentioned pork.","answer_zh":"店员提到了猪肉。"}'))])
        state=ChatState(scenario='food',budget=300,guests=4,dietary=['no_pork'],pork_free_guests=2)
        r=assist(AssistantRequest(text='What did they say?',state=state,place='餐厅',last_staff='有猪肉'))
        self.assertTrue(r['available']);self.assertIn('pork',r['answer_en'])
        self.assertEqual(state.budget,300);self.assertEqual(state.pork_free_guests,2)
        self.assertEqual(client.return_value.chat.completions.create.call_count,1)
    @patch('backend.config.settings')
    @patch('openai.OpenAI')
    def test_model_failure_is_explicit_and_does_not_leak_error(self,client,settings):
        settings.return_value={'LLM_API_KEY':'test-only','LLM_BASE_URL':'https://example.invalid','LLM_MODEL':'test-model'}
        client.side_effect=RuntimeError('secret diagnostic')
        r=assist(AssistantRequest(text='What did they say?',state=ChatState(),place='餐厅'))
        self.assertFalse(r['available']);self.assertEqual(r['reason'],'model_unavailable')
        self.assertNotIn('secret',str(r))
    @patch('backend.config.settings')
    @patch('openai.OpenAI')
    def test_rate_limit_is_reported_without_details(self,client,settings):
        settings.return_value={'LLM_API_KEY':'test-only','LLM_BASE_URL':'https://example.invalid','LLM_MODEL':'test-model'}
        error=RuntimeError('sensitive provider diagnostic');error.status_code=429
        client.side_effect=error
        r=assist(AssistantRequest(text='Hello',state=ChatState()))
        self.assertEqual(r['reason'],'rate_limited');self.assertNotIn('diagnostic',str(r))
    @patch('backend.config.settings')
    def test_missing_model_key_falls_back(self,settings):
        settings.return_value={'LLM_API_KEY':''}
        r=assist(AssistantRequest(text='What did they say?',state=ChatState()))
        self.assertEqual(r['reason'],'not_configured')
    def test_chinese_landmark_and_explicit_budget_change(self):
        r=self.send('我在上海外滩附近想吃素，预算80元')
        self.assertEqual(r['state']['near'],'外滩')
        r=self.send('预算改成100元',r['state']);self.assertEqual(r['state']['budget'],100)
    def test_mixed_known_and_unknown_allergy_stays_unresolved(self):
        r=self.send('I want food in Shanghai. I am allergic to peanuts and kiwi.')
        self.assertIn('peanut',r['state']['allergies'])
        self.assertTrue(r['state']['extra_allergy'])
        self.assertFalse(r['state']['allergy_known'])
    def test_unknown_allergen_is_not_dropped(self):
        r=self.send('上海吃饭，花生过敏，鱼过敏，素食，预算60元，30分钟，1人，支付宝')
        self.assertEqual(r['mode'],'food_search');self.assertIn('peanut',r['state']['allergies']);self.assertIn('fish',r['state']['allergies'])

if __name__=='__main__':unittest.main()
