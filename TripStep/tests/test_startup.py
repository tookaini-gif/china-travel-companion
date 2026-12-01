import io, json, unittest
from unittest.mock import patch
from run import choose_server_port
from backend.version import source_build_id

class StartupTests(unittest.TestCase):
    @patch('run.urllib.request.urlopen')
    @patch('run.socket.socket')
    def test_old_server_is_skipped(self,socket,open_url):
        socket.return_value.__enter__.return_value.connect_ex.side_effect=[0,1]
        open_url.return_value.__enter__.return_value=io.BytesIO(json.dumps({'service':'TripStep'}).encode())
        self.assertEqual(choose_server_port(9000),(9001,False))
    @patch('run.urllib.request.urlopen')
    @patch('run.socket.socket')
    def test_matching_server_is_reused(self,socket,open_url):
        socket.return_value.__enter__.return_value.connect_ex.return_value=0
        open_url.return_value.__enter__.return_value=io.BytesIO(json.dumps({'service':'TripStep','build_id':source_build_id(),'source_changed':False}).encode())
        self.assertEqual(choose_server_port(9000),(9000,True))

if __name__=='__main__':unittest.main()
