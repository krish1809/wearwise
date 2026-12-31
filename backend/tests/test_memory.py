"""The allocator's settings, tried in a process of their own, since they change all of it."""

import subprocess
import sys

import pytest

# Several threads each fill and free about 60 MB in photo-sized pieces, then all stay alive, as
# the API's do. Prints how many MB more the process holds afterwards.
PROGRAM = """
import re, sys, threading
from app.core.memory import return_freed_memory

def held():
    return int(re.search(r"VmRSS:\\s+(\\d+)", open("/proc/self/status").read())[1]) // 1024

if sys.argv[1] == "set":
    assert return_freed_memory()
before = held()
done, leave = threading.Barrier(7), threading.Event()

def work():
    # Freeing the first large piece teaches the default allocator to keep the later ones; the
    # small one after them, still in use, then holds them all in place.
    for _ in range(3):
        pieces = [bytearray(b"x") * 1_000_000 for _ in range(60)]
        small = bytearray(5_000)
        del pieces
    done.wait()
    leave.wait()

for _ in range(6):
    threading.Thread(target=work).start()
done.wait()
print(held() - before)
leave.set()
"""


@pytest.mark.skipif(sys.platform != "linux", reason="The settings are for Linux's allocator")
def test_freed_memory_goes_back_to_the_system() -> None:
    result = subprocess.run(
        [sys.executable, "-c", PROGRAM, "set"], capture_output=True, text=True, check=True
    )
    assert int(result.stdout.splitlines()[-1]) < 20
