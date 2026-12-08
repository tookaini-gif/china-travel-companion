"""No-network planning tests; map feedback is supplied by explicit tool doubles."""
from datetime import datetime, timezone, timedelta
import os
from pathlib import Path
import sys
import time
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"backend"))
import trip_agent as agent


NOW=datetime(2026,12,8,10,0,tzinfo=timezone(timedelta(hours=8)))
BASE={"date":"2026-12-09","people":2,"city":"上海","origin":"复旦大学","destination":"上海博物馆",
      "departure_time":"12:00","arrival_time":"14:00","include_meal":True,"meal_minutes":45,"transport":"transit"}


def place(name,lon=121.5,lat=31.2):
    return {"formatted_address":name,"city":"上海市","lon":lon,"lat":lat,"matched":True}


def map_backend(route_minutes=30,candidates=None):
    return SimpleNamespace(
        AMAP_KEY="test-only-not-a-real-key",
        amap_search_place=Mock(side_effect=lambda name,city:place(name)),
        amap_route=Mock(return_value={"duration_min":route_minutes,"distance_km":2,"cost_cny":"3","steps":[]}),
        amap_walking_directions=Mock(return_value={"duration_min":route_minutes,"distance_km":2,"steps":[]}),
        amap_search_nearby=Mock(return_value=candidates if candidates is not None else [{**place("近餐厅"),"name":"近餐厅"}]),
    )


class AgentTests(unittest.TestCase):
    def setUp(self):
        self.env=patch.dict(os.environ,{"AMAP_KEY":"","LLM_API_KEY":""})
        self.env.start()
        self.fake=SimpleNamespace(AMAP_KEY=None)
        self.backend=patch.object(agent,"_backend",return_value=self.fake)
        self.backend.start()

    def tearDown(self):
        self.backend.stop()
        self.env.stop()

    def test_missing_slots_are_questions_with_dependency_plan(self):
        result=agent.build_plan("想安排一次旅行",{},NOW)
        self.assertEqual(result["status"],"needs_input")
        self.assertEqual(len(result["missing"]),7)
        self.assertEqual(len(result["questions"]),7)
        self.assertTrue(result["tasks"][-1]["depends_on"])
        self.assertFalse(result["capabilities"]["map_configured"])
        self.assertEqual(result["tool_trace"],[])

    def test_goal_extracts_relative_date_people_and_roles(self):
        result=agent.build_plan("明天两个人在上海，12:00出发，14:00到达，先吃午餐",{},NOW)
        c=result["constraints"]
        self.assertEqual(c["date"],"2026-12-09")
        self.assertEqual(c["people"],2)
        self.assertEqual(c["departure_time"],"12:00")
        self.assertEqual(c["arrival_time"],"14:00")
        self.assertTrue(c["include_meal"])
        self.assertIn("origin",result["missing"])

    def test_clock_roles_are_not_swapped_or_reused(self):
        for goal in ("出发12:00 到达14:00", "12:00出发14:00到达", "depart at 12:00 arrive by 14:00"):
            result=agent.build_plan(goal,{},NOW)
            self.assertEqual(result["constraints"]["departure_time"],"12:00",goal)
            self.assertEqual(result["constraints"]["arrival_time"],"14:00",goal)

    def test_latest_relative_date_correction_wins(self):
        result=agent.build_plan("不是后天，改成明天",BASE,NOW)
        self.assertEqual(result["constraints"]["date"],"2026-12-09")

    def test_new_goal_updates_remembered_fields_and_is_explained(self):
        result=agent.build_plan("明天三个人在上海",{**BASE,"people":2},NOW)
        self.assertEqual(result["constraints"]["people"],3)
        self.assertTrue(any(item.get("field")=="people" for item in result["observations"]))

    def test_goal_extraction_overrides_form_defaults_but_replan_keeps_edits(self):
        result=agent.build_plan("明天两个人先吃午饭",{"people":1,"include_meal":False},NOW)
        self.assertEqual(result["constraints"]["people"],2)
        self.assertTrue(result["constraints"]["include_meal"])
        result=agent.build_plan("明天两个人先吃午饭",{"people":3,"include_meal":False},NOW,parse_goal=False)
        self.assertEqual(result["constraints"]["people"],3)
        self.assertFalse(result["constraints"]["include_meal"])

    def test_english_example_people_override_default(self):
        result=agent.build_plan("Tomorrow, two people: have lunch in Shanghai",{"people":1,"include_meal":False},NOW)
        self.assertEqual(result["constraints"]["people"],2)
        self.assertTrue(result["constraints"]["include_meal"])

    def test_correction_overrides_memory_without_destroying_other_slots(self):
        result=agent.build_plan("不是明天，改为后天，改成三个人",BASE,NOW)
        self.assertEqual(result["constraints"]["date"],"2026-12-10")
        self.assertEqual(result["constraints"]["people"],3)
        self.assertEqual(result["constraints"]["origin"],BASE["origin"])

    def test_cross_task_memory_does_not_reuse_stale_endpoints_or_deadlines(self):
        first=agent.build_plan("午餐后去博物馆",BASE,NOW)
        second=agent.build_plan("另一个任务：买杯咖啡",first["memory"],NOW)
        self.assertEqual(second["constraints"]["city"],"上海")
        self.assertEqual(second["constraints"]["people"],2)
        self.assertNotIn("destination",second["constraints"])
        self.assertIn("arrival_time",second["missing"])

    def test_no_api_never_produces_a_fake_route(self):
        result=agent.check_plan("午餐后去博物馆",BASE,NOW)
        self.assertEqual(result["status"],"needs_configuration")
        self.assertEqual(result["verification"],"unavailable")
        self.assertNotIn("schedule",result)
        self.assertEqual(result["tool_trace"],[])

    def test_manual_estimate_is_separate_and_can_reveal_conflict(self):
        result=agent.check_plan("午餐后去博物馆",{**BASE,"travel_minutes":90},NOW)
        self.assertEqual(result["status"],"conflict")
        self.assertEqual(result["schedule"]["slack_minutes"],-15)
        self.assertEqual(result["verification"],"user_estimate")
        self.assertEqual(result["source"],"user_estimate")
        self.assertTrue(any(a["id"]=="earlier" for a in result["alternatives"]))
        self.assertFalse(any(a["verified"] for a in result["alternatives"]))

    def test_manual_estimate_fit_remains_estimate_not_verified_locations(self):
        result=agent.check_plan("去博物馆",{**BASE,"travel_minutes":30,"include_meal":False},NOW)
        self.assertEqual(result["status"],"checked")
        self.assertEqual(result["verification"],"user_estimate")
        destination=next(t for t in result["tasks"] if t["id"]=="destination")
        self.assertNotEqual(destination["status"],"done")
        self.assertTrue(any("未验证" in w or "不验证" in w for w in result["warnings"]))

    def test_midnight_is_not_silently_assumed_and_explicit_next_day_works(self):
        constraints={**BASE,"departure_time":"23:00","arrival_time":"00:30","travel_minutes":60,"include_meal":False}
        result=agent.check_plan("晚上出行",constraints,NOW)
        self.assertEqual(result["status"],"conflict")
        self.assertEqual(result["conflicts"][0]["code"],"time_order")
        result=agent.check_plan("次日到达",{**constraints,"arrival_next_day":True},NOW)
        self.assertEqual(result["status"],"checked")
        self.assertTrue(result["schedule"]["arrival_at"].startswith("2026-12-10"))
        self.assertTrue(result["schedule"]["deadline_at"].endswith("+08:00"))

    def test_past_or_invalid_date_not_exportable(self):
        result=agent.check_plan("出行",{**BASE,"date":"2026-12-07","travel_minutes":30},NOW)
        self.assertEqual(result["status"],"conflict")
        with self.assertRaises(HTTPException):
            agent.build_plan("出行",{**BASE,"date":"2026-02-30"},NOW)

    def test_departure_earlier_today_is_not_a_future_checked_trip(self):
        result=agent.check_plan("出行",{**BASE,"date":"2026-12-08","departure_time":"09:00","travel_minutes":30},NOW)
        self.assertEqual(result["status"],"conflict")
        self.assertEqual(result["conflicts"][0]["code"],"past_departure")

    def test_check_does_not_reapply_old_goal_corrections_over_form_edits(self):
        old=agent.build_plan("改成三个人",BASE,NOW)
        self.assertEqual(old["constraints"]["people"],3)
        edited={**old["constraints"],"people":4,"travel_minutes":30}
        checked=agent.check_plan(old["goal"],edited,NOW)
        self.assertEqual(checked["constraints"]["people"],4)
        replanned=agent.build_plan(old["goal"],edited,NOW,parse_goal=False)
        self.assertEqual(replanned["constraints"]["people"],4)

    def test_real_tool_chain_replans_using_two_legs_not_nearest_label(self):
        candidates=[{**place("最近但绕路"),"name":"最近但绕路"},{**place("更合适餐厅"),"name":"更合适餐厅"}]
        backend=map_backend(candidates=candidates)
        def route(origin,destination,city):
            names={origin.get("name") or origin["formatted_address"],destination.get("name") or destination["formatted_address"]}
            minutes=50 if "最近但绕路" in names else 15
            return {"duration_min":minutes,"steps":[],"distance_km":2}
        backend.amap_route.side_effect=route
        with patch.object(agent,"_backend",return_value=backend):
            result=agent.check_plan("午餐后去博物馆",BASE,NOW)
        self.assertEqual(result["status"],"checked")
        self.assertEqual(result["selected_meal"]["name"],"更合适餐厅")
        self.assertEqual(result["travel_minutes"],30)
        self.assertTrue(result["replanned"])
        self.assertEqual(backend.amap_route.call_count,5)
        self.assertEqual(result["verification"],"map_estimate")
        self.assertTrue(any("两段交通" in item["message"] for item in result["observations"]))

    def test_tool_feedback_lateness_generates_input_patches(self):
        backend=map_backend(route_minutes=60)
        with patch.object(agent,"_backend",return_value=backend):
            result=agent.check_plan("午餐后去博物馆",BASE,NOW)
        self.assertEqual(result["status"],"conflict")
        self.assertEqual(result["schedule"]["total_minutes"],165)
        earlier=next(a for a in result["alternatives"] if a["id"]=="earlier")
        self.assertEqual(earlier["patch"]["departure_time"],"11:05")
        self.assertFalse(earlier["verified"])
        self.assertEqual(next(a for a in result["alternatives"] if a["id"]=="skip-meal")["patch"],{"include_meal":False})

    def test_map_failure_does_not_fallback_to_unlabelled_manual_success(self):
        backend=map_backend()
        backend.amap_route.return_value=None
        with patch.object(agent,"_backend",return_value=backend):
            result=agent.check_plan("去博物馆",{**BASE,"travel_minutes":30,"include_meal":False},NOW)
        self.assertNotEqual(result["status"],"checked")
        self.assertEqual(result["verification"],"unavailable")
        self.assertNotIn("schedule",result)

    def test_mismatched_place_and_cross_city_are_blocking(self):
        for changes,code in (({"matched":False},"place_unconfirmed"),({"city":"北京市"},"cross_city")):
            backend=map_backend()
            backend.amap_search_place.side_effect=lambda name,city:{**place(name),**changes}
            with patch.object(agent,"_backend",return_value=backend):
                result=agent.check_plan("去博物馆",BASE,NOW)
            self.assertEqual(result["status"],"conflict")
            self.assertIn(code,[c["code"] for c in result["conflicts"]])
            self.assertFalse(backend.amap_route.called)

    def test_invalid_tool_duration_is_not_a_success(self):
        backend=map_backend(route_minutes=-5)
        with patch.object(agent,"_backend",return_value=backend):
            result=agent.check_plan("出行",{**BASE,"include_meal":False},NOW)
        self.assertEqual(result["verification"],"unavailable")

    def test_tool_timeout_has_explicit_status(self):
        backend=map_backend()
        backend.amap_search_place.side_effect=lambda *_:(time.sleep(.1) or place("迟到的结果"))
        with patch.object(agent,"_backend",return_value=backend),patch.object(agent,"TOOL_TIMEOUT_SECONDS",.005):
            result=agent.check_plan("出行",BASE,NOW)
        self.assertEqual(result["verification"],"unavailable")
        self.assertTrue(any(t["status"]=="timeout" for t in result["tool_trace"]))
        time.sleep(.12)

    def test_plan_fingerprint_changes_with_critical_input_or_feedback(self):
        one=agent.check_plan("出行",{**BASE,"travel_minutes":30},NOW)
        same=agent.check_plan("出行",{**BASE,"travel_minutes":30},NOW)
        two=agent.check_plan("出行",{**BASE,"travel_minutes":31},NOW)
        three=agent.check_plan("出行",{**BASE,"travel_minutes":30,"people":3},NOW)
        self.assertEqual(one["plan_id"],same["plan_id"])
        self.assertNotEqual(one["plan_id"],two["plan_id"])
        self.assertNotEqual(one["plan_id"],three["plan_id"])

    def test_budget_is_retained_without_claiming_verified_price(self):
        result=agent.check_plan("出行",{**BASE,"travel_minutes":30,"budget_cny":100},NOW)
        self.assertEqual(result["constraints"]["budget_cny"],100)
        self.assertTrue(any("预算" in warning for warning in result["warnings"]))

    def test_endpoint_schema_and_bad_inputs(self):
        app=FastAPI()
        app.include_router(agent.router)
        with TestClient(app) as client,patch.object(agent,"_now",return_value=NOW):
            response=client.post("/api/trip-agent/plan",json={"goal":"明天两个人在上海","constraints":{}})
            self.assertEqual(response.status_code,200)
            self.assertIn("plan_id",response.json())
            self.assertEqual(client.post("/api/trip-agent/check",json={"goal":"出行","constraints":{"travel_minutes":-5}}).status_code,400)
            self.assertEqual(client.post("/api/trip-agent/plan",json={"goal":" "}).status_code,400)
            self.assertFalse(client.get("/api/trip-agent/capabilities").json()["llm_used"])

    def test_all_new_endpoints_reject_foreign_origin(self):
        app=FastAPI()
        app.include_router(agent.router)
        with TestClient(app,base_url="http://localhost") as client:
            for method,path in (("GET","capabilities"),("POST","plan"),("POST","check")):
                response=client.request(method,"/api/trip-agent/"+path,headers={"origin":"https://evil.example"},json={"goal":"出行"})
                self.assertEqual(response.status_code,403)
                self.assertEqual(response.json()["detail"],"cross_origin_request")
            self.assertEqual(client.get("/api/trip-agent/capabilities",headers={"origin":"http://localhost"}).status_code,200)


if __name__=="__main__":
    unittest.main()
