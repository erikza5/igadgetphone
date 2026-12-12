import logging

from django.core.cache import cache


logger = logging.getLogger(__name__)


def safe_get(key):
    try:
        return cache.get(key)
    except Exception:
        logger.warning("Cache read failed; using the database.", exc_info=True)
        return None


def safe_set(key, value, timeout):
    try:
        cache.set(key, value, timeout=timeout)
    except Exception:
        logger.warning("Cache write failed; continuing without cache.", exc_info=True)


def safe_delete(key):
    try:
        cache.delete(key)
    except Exception:
        logger.warning("Cache invalidation failed; cached data will expire by TTL.", exc_info=True)
