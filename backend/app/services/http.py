"""Pooled requests with bounded caching and per-process upstream pacing."""

import asyncio
import time
from collections import OrderedDict
from typing import Any

import httpx

Params = dict[str, str | int]
CacheKey = tuple[str, tuple[tuple[str, str | int], ...]]


class JsonClient:
    def __init__(self, base_url: str, *, capacity: int = 512, interval: float = 0.055):
        self.base_url = base_url
        self.capacity = capacity
        self.interval = interval
        self._cache: OrderedDict[CacheKey, tuple[float, dict[str, Any]]] = OrderedDict()
        self._pool: httpx.AsyncClient | None = None
        self._next_request = 0.0
        self._pace = asyncio.Lock()

    @property
    def pool(self) -> httpx.AsyncClient:
        if self._pool is None:
            self._pool = httpx.AsyncClient(
                base_url=self.base_url,
                timeout=httpx.Timeout(4.0, connect=2.5),
                limits=httpx.Limits(max_connections=8),
            )
        return self._pool

    async def close(self) -> None:
        if self._pool is not None:
            await self._pool.aclose()
            self._pool = None
        self._pace = asyncio.Lock()

    async def get(self, path: str, **params: str | int) -> dict[str, Any]:
        key = (path, tuple(sorted(params.items())))
        cached = self._cache.get(key)
        if cached and cached[0] > time.monotonic():
            self._cache.move_to_end(key)
            return cached[1]

        result = await self._fetch(path, params)
        ttl = 3600 if result else 60
        self._cache[key] = (time.monotonic() + ttl, result)
        if len(self._cache) > self.capacity:
            self._cache.popitem(last=False)
        return result

    async def _fetch(self, path: str, params: Params) -> dict[str, Any]:
        for attempt in range(2):
            async with self._pace:
                await asyncio.sleep(max(0, self._next_request - time.monotonic()))
                self._next_request = time.monotonic() + self.interval
            try:
                response = await self.pool.get(path, params=params)
                if response.status_code == 404:
                    return {}
                response.raise_for_status()
                result = response.json()
                if not isinstance(result, dict):
                    raise httpx.DecodingError("Expected a JSON object")
                return result
            except httpx.HTTPStatusError as exc:
                if attempt or exc.response.status_code not in (429, 500, 502, 503, 504):
                    raise
            except httpx.TransportError:
                if attempt:
                    raise
            await asyncio.sleep(0.4)
        raise RuntimeError("No request attempted")
