import { useState, useCallback, useEffect, useRef } from "react";

export function useFavorites() {
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load favorites from API on mount
  useEffect(() => {
    fetch("/api/favorites")
      .then((res) => res.json())
      .then((data: string[]) => {
        setFavorites(new Set(data));
        setLoaded(true);
      })
      .catch((err) => {
        console.error("Failed to load favorites:", err);
        setLoaded(true);
      });
  }, []);

  // Debounced save to API
  const saveFavorites = useCallback((newFavorites: Set<string>) => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }
    saveTimeoutRef.current = setTimeout(() => {
      fetch("/api/favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify([...newFavorites]),
      }).catch((err) => {
        console.error("Failed to save favorites:", err);
      });
    }, 500);
  }, []);

  const toggleFavorite = useCallback((sessionId: string) => {
    setFavorites((prev) => {
      const next = new Set(prev);
      if (next.has(sessionId)) {
        next.delete(sessionId);
      } else {
        next.add(sessionId);
      }
      saveFavorites(next);
      return next;
    });
  }, [saveFavorites]);

  const isFavorite = useCallback(
    (sessionId: string) => favorites.has(sessionId),
    [favorites]
  );

  return {
    favorites,
    toggleFavorite,
    isFavorite,
    count: favorites.size,
    loaded,
  };
}
