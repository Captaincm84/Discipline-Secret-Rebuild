"""Windows user-scoped DPAPI storage: the refresh token is never written in plaintext."""
import ctypes
import json
import os
from ctypes import wintypes
from pathlib import Path


class Blob(ctypes.Structure):
    _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_ubyte))]


def crypt(data: bytes, protect: bool) -> bytes:
    raw = ctypes.create_string_buffer(data)
    source = Blob(len(data), ctypes.cast(raw, ctypes.POINTER(ctypes.c_ubyte)))
    destination = Blob()
    dll = ctypes.WinDLL("crypt32", use_last_error=True)
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.LocalFree.argtypes = [ctypes.c_void_p]
    kernel.LocalFree.restype = ctypes.c_void_p
    if protect:
        ok = dll.CryptProtectData(ctypes.byref(source), "Discipline Secrets MT5 connection", None, None, None, 1, ctypes.byref(destination))
    else:
        ok = dll.CryptUnprotectData(ctypes.byref(source), None, None, None, None, 1, ctypes.byref(destination))
    if not ok:
        raise ctypes.WinError(ctypes.get_last_error())
    try:
        return ctypes.string_at(destination.pbData, destination.cbData)
    finally:
        kernel.LocalFree(destination.pbData)


class SessionStore:
    def __init__(self, directory: Path):
        self.directory = directory
        self.directory.mkdir(parents=True, exist_ok=True)
        self.file = directory / "connection.dat"
        self.disabled = directory / "disconnected"

    def read(self):
        if self.disabled.exists() or not self.file.exists():
            return None
        return json.loads(crypt(self.file.read_bytes(), False))

    def save(self, value):
        if self.disabled.exists():
            raise InterruptedError("Connection cancelled.")
        temporary = self.file.with_suffix(".tmp")
        temporary.write_bytes(crypt(json.dumps(value).encode("utf-8"), True))
        if self.disabled.exists():
            temporary.unlink(missing_ok=True)
            raise InterruptedError("Connection cancelled.")
        os.replace(temporary, self.file)

    def disconnect(self):
        self.disabled.touch()
        self.file.unlink(missing_ok=True)
        self.file.with_suffix(".tmp").unlink(missing_ok=True)
