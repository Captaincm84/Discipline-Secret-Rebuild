"""Build a local Windows connector installer using the installed Python runtime and .NET Framework compiler.
No OpenRouter secret or OAuth session is included. Only the public project URL/key are embedded.
"""
import importlib.metadata
import os
import subprocess
import sys
import zipfile
import shutil
import hashlib
from datetime import datetime
from pathlib import Path

import MetaTrader5
import numpy

BRIDGE = Path(__file__).resolve().parent.parent
SOURCE = BRIDGE / "connector"
RELEASE = Path(os.environ.get("CONNECTOR_OUTPUT_DIR", str(BRIDGE / "releases" / "Archive" / "BuildArtifacts"))).resolve()
RELEASE.mkdir(parents=True, exist_ok=True)
PYTHON = Path(sys.base_prefix)
CSC = Path(os.environ["WINDIR"]) / "Microsoft.NET" / "Framework64" / "v4.0.30319" / "csc.exe"


def compile_exe(source, target, references, resource=None):
    args = [str(CSC), "/nologo", "/target:winexe", "/platform:x64", "/optimize+", f"/out:{target}"]
    args += ["/reference:" + ref for ref in references]
    if resource:
        args += [f"/resource:{resource},connector-payload.zip"]
    subprocess.run(args + [str(source)], check=True)


def write_tree(z, source, destination, exclude=()):
    for file in source.rglob("*"):
        if file.is_file():
            relative = file.relative_to(source)
            if any(part in exclude for part in relative.parts) or file.suffix in (".pyc", ".pyo"):
                continue
            z.write(file, (destination / relative).as_posix())


def main():
    connector = RELEASE / "Connector.exe"
    compile_exe(SOURCE / "Connector.cs", connector, ["System.Windows.Forms.dll", "System.Drawing.dll", "System.Web.Extensions.dll"])
    config = {}
    for line in (BRIDGE / ".env").read_text(encoding="utf-8").splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            key, value = line.split("=", 1)
            if key.strip() in ("SUPABASE_URL", "SUPABASE_ANON_KEY", "MT5_PATH"):
                config[key.strip()] = value.strip()
    assert config.get("SUPABASE_URL", "").startswith("https://") and config.get("SUPABASE_ANON_KEY")
    # The legacy project's public anon key must not be a service-role key.
    import base64, json
    public_key = config["SUPABASE_ANON_KEY"].strip('"').strip("'")
    if not public_key.startswith("sb_publishable_"):
        try:
            claims = json.loads(base64.urlsafe_b64decode(public_key.split(".")[1] + "==="))
        except Exception as exc:
            raise ValueError("Unknown Supabase key type; use a publishable key.") from exc
        if claims.get("role") != "anon":
            raise ValueError("Only a Supabase anon/publishable key may be packaged.")
    payload = RELEASE / "connector-payload.zip"
    with zipfile.ZipFile(payload, "w", zipfile.ZIP_DEFLATED, compresslevel=5) as z:
        z.write(connector, "Connector.exe")
        for file in [BRIDGE / "bridge.py", SOURCE / "worker.py", SOURCE / "secure_store.py"]:
            z.write(file, file.name)
        z.writestr(".env", "\n".join(f"{k}={v}" for k,v in config.items()) + "\n")
        for name in ("python.exe", "python314.dll", "python3.dll", "vcruntime140.dll", "vcruntime140_1.dll", "LICENSE.txt", "NEWS.txt"):
            file = PYTHON / name
            if file.exists():
                z.write(file, "runtime/" + name)
        write_tree(z, PYTHON / "DLLs", Path("runtime/DLLs"), ("__pycache__",))
        write_tree(z, PYTHON / "Lib", Path("runtime/Lib"), ("site-packages", "__pycache__", "test", "tests", "idlelib", "ensurepip", "tkinter", "turtledemo"))
        for module, name in ((MetaTrader5, "MetaTrader5"), (numpy, "numpy")):
            package = Path(module.__file__).parent
            write_tree(z, package, Path("runtime/Lib/site-packages") / package.name, ("__pycache__", "tests", "test"))
            dist = importlib.metadata.distribution(name)
            metadata_dir = Path(dist._path)
            write_tree(z, metadata_dir, Path("runtime/Lib/site-packages") / metadata_dir.name)
            libs = package.parent / (name.lower() + ".libs")
            if libs.exists():
                write_tree(z, libs, Path("runtime/Lib/site-packages") / libs.name)
    setup = RELEASE / "MT5_Connector_Setup.exe"
    compile_exe(SOURCE / "Setup.cs", setup,
                ["System.Windows.Forms.dll", "System.IO.Compression.dll", "System.IO.Compression.FileSystem.dll"], payload)
    with zipfile.ZipFile(payload) as z:
        assert z.testzip() is None
        assert "runtime/python.exe" in z.namelist()
    published = BRIDGE / "releases" / "MT5_Connector_Setup.exe"
    if published.exists():
        backup = BRIDGE / "releases" / "Archive" / ("Installer_" + datetime.now().strftime("%Y-%m-%d_%H-%M-%S"))
        backup.mkdir(parents=True, exist_ok=False)
        shutil.copy2(published, backup / published.name)
    shutil.copy2(setup, published)
    assert hashlib.sha256(setup.read_bytes()).digest() == hashlib.sha256(published.read_bytes()).digest()
    print("Built:", published, published.stat().st_size)


if __name__ == "__main__":
    main()
