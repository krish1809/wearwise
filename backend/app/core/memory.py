"""Give memory back to the system as soon as a photo is done with.

By default Linux's allocator keeps freed memory for next time, separately for each thread, and
the API answers from many threads. Working on six photos that way grew it past 900 MB; the free
server stops the API at 512. With these settings the same work stays under 400 MB (D82).
"""

import ctypes
import logging

log = logging.getLogger(__name__)

# From glibc's malloc.h.
M_TRIM_THRESHOLD = -1
M_MMAP_THRESHOLD = -3
M_ARENA_MAX = -8

KEEP_AT_MOST = 64 * 1024


def return_freed_memory() -> bool:
    """Call before any thread starts. False where the allocator isn't glibc's (a Mac)."""
    try:
        mallopt = ctypes.CDLL(None).mallopt
    except AttributeError, OSError:
        log.info("This system's memory allocator has no such settings; left as it is")
        return False
    settings = [
        (M_ARENA_MAX, 2),
        # Anything larger, such as a photo, is taken from the system and given straight back.
        (M_MMAP_THRESHOLD, KEEP_AT_MOST),
        (M_TRIM_THRESHOLD, KEEP_AT_MOST),
    ]
    # Every setting is tried, even after one that fails.
    return all([mallopt(name, value) == 1 for name, value in settings])
