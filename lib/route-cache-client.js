const routeCache = new Map();
const ROUTE_STORAGE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function createRouteKey(userLocation, destination) {
  if (!userLocation || !destination) {
    return null;
  }

  return [
    userLocation.latitude.toFixed(3),
    userLocation.longitude.toFixed(3),
    destination[0].toFixed(5),
    destination[1].toFixed(5)
  ].join(":");
}

export function getCachedRoute(routeKey) {
  if (!routeKey) {
    return null;
  }

  const mem = routeCache.get(routeKey);
  if (mem) {
    return mem;
  }

  try {
    const raw = localStorage.getItem(`deturno_route_${routeKey}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.value && Date.now() - parsed.cachedAt < ROUTE_STORAGE_TTL_MS) {
        routeCache.set(routeKey, parsed.value);
        return parsed.value;
      }
    }
  } catch {}

  return null;
}

export function setCachedRoute(routeKey, value) {
  if (!routeKey) {
    return;
  }

  routeCache.set(routeKey, value);
  if (value && !value.fallback) {
    try {
      localStorage.setItem(
        `deturno_route_${routeKey}`,
        JSON.stringify({ cachedAt: Date.now(), value })
      );
    } catch {}
  }
}

export async function ensureRouteCached(userLocation, pharmacy) {
  const destination =
    pharmacy?.latitude != null && pharmacy?.longitude != null
      ? [pharmacy.latitude, pharmacy.longitude]
      : null;

  const routeKey = createRouteKey(userLocation, destination);
  const existing = getCachedRoute(routeKey);

  if (existing || !routeKey || !destination) {
    return existing;
  }

  const params = new URLSearchParams({
    fromLat: userLocation.latitude.toFixed(3),
    fromLng: userLocation.longitude.toFixed(3),
    toLat: destination[0].toFixed(5),
    toLng: destination[1].toFixed(5)
  });

  try {
    const response = await fetch(`/api/route?${params.toString()}`);
    if (!response.ok) {
      throw new Error("route_failed");
    }

    const data = await response.json();
    const cached = {
      points: data.points ?? [],
      fallback: Boolean(data.fallback)
    };

    setCachedRoute(routeKey, cached);
    return cached;
  } catch {
    const fallback = {
      points: [
        [userLocation.latitude, userLocation.longitude],
        destination
      ],
      fallback: true
    };

    setCachedRoute(routeKey, fallback);
    return fallback;
  }
}
