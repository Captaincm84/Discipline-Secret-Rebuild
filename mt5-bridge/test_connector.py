import tempfile
import unittest
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).parent / "connector"))
from secure_store import SessionStore


class SecureConnectorTest(unittest.TestCase):
    def test_dpapi_and_explicit_disconnect(self):
        root = Path(__file__).parent / "releases"
        root.mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(dir=root, ignore_cleanup_errors=True) as directory:
            store = SessionStore(Path(directory))
            self.assertIsNone(store.read())
            fake = {"session": {"refresh_token": "fake-test-token"}, "account": "test"}
            store.save(fake)
            self.assertNotIn(b"fake-test-token", store.file.read_bytes())
            self.assertEqual(SessionStore(Path(directory)).read(), fake)
            store.disconnect()
            self.assertIsNone(store.read())
            self.assertFalse(store.file.exists())
            with self.assertRaises(InterruptedError):
                store.save(fake)


if __name__ == "__main__":
    unittest.main()
