import { useState, useMemo, memo, useRef, useEffect, useCallback } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { Session } from "@claude-run/api";
import { formatTime } from "../utils";

interface SearchResult {
  session: Session;
  score: number;
  matchContext?: string;
}

interface SessionListProps {
  sessions: Session[];
  selectedSession: string | null;
  onSelectSession: (sessionId: string) => void;
  loading?: boolean;
  onToggleFavorite?: (sessionId: string) => void;
  isFavorite?: (sessionId: string) => boolean;
}

function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}

const SessionList = memo(function SessionList(props: SessionListProps) {
  const { sessions, selectedSession, onSelectSession, loading, onToggleFavorite, isFavorite } = props;
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const parentRef = useRef<HTMLDivElement>(null);

  const debouncedSearch = useDebounce(search, 300);

  // Perform search when debounced search value changes
  useEffect(() => {
    if (!debouncedSearch.trim()) {
      setSearchResults(null);
      return;
    }

    setSearching(true);
    fetch(`/api/search?q=${encodeURIComponent(debouncedSearch)}`)
      .then((res) => res.json())
      .then((results: SearchResult[]) => {
        setSearchResults(results);
        setSearching(false);
      })
      .catch((err) => {
        console.error("Search error:", err);
        setSearching(false);
      });
  }, [debouncedSearch]);

  // When not searching, use the passed sessions; when searching, use search results
  const displaySessions = useMemo(() => {
    if (searchResults !== null) {
      return searchResults.map((r) => r.session);
    }
    return sessions;
  }, [sessions, searchResults]);

  // Map session id to match context for display
  const matchContextMap = useMemo(() => {
    if (!searchResults) return new Map<string, string>();
    const map = new Map<string, string>();
    for (const r of searchResults) {
      if (r.matchContext) {
        map.set(r.session.id, r.matchContext);
      }
    }
    return map;
  }, [searchResults]);

  const virtualizer = useVirtualizer({
    count: displaySessions.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 76,
    overscan: 10,
    measureElement: (element) => element.getBoundingClientRect().height,
  });

  const isSearching = searching || (search.trim() !== "" && search !== debouncedSearch);

  return (
    <div className="h-full overflow-hidden bg-zinc-950 flex flex-col">
      <div className="px-3 py-2 border-b border-zinc-800/60">
        <div className="flex items-center gap-2 text-zinc-500">
          <svg
            className="w-4 h-4 flex-shrink-0"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search..."
            className="flex-1 bg-transparent text-sm text-zinc-200 placeholder-zinc-600 focus:outline-none"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="text-zinc-600 hover:text-zinc-400 transition-colors"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          )}
        </div>
      </div>

      <div ref={parentRef} className="flex-1 overflow-y-auto">
        {loading || isSearching ? (
          <div className="flex items-center justify-center py-8">
            <svg
              className="w-5 h-5 text-zinc-600 animate-spin"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
          </div>
        ) : displaySessions.length === 0 ? (
          <p className="py-8 text-center text-xs text-zinc-600">
            {search ? "No sessions match" : "No sessions found"}
          </p>
        ) : (
          <div
            style={{
              height: `${virtualizer.getTotalSize()}px`,
              width: "100%",
              position: "relative",
            }}
          >
            {virtualizer.getVirtualItems().map((virtualItem) => {
              const session = displaySessions[virtualItem.index];
              const matchContext = matchContextMap.get(session.id);
              const favorited = isFavorite?.(session.id) ?? false;
              return (
                <div
                  key={session.id}
                  data-index={virtualItem.index}
                  ref={virtualizer.measureElement}
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    transform: `translateY(${virtualItem.start}px)`,
                  }}
                  className={`px-3 py-3.5 text-left transition-colors overflow-hidden border-b border-zinc-800/40 ${
                    selectedSession === session.id
                      ? "bg-cyan-700/30"
                      : "hover:bg-zinc-900/60"
                  } ${virtualItem.index === 0 ? "border-t border-t-zinc-800/40" : ""}`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <button
                      onClick={() => onSelectSession(session.id)}
                      className="flex-1 flex items-center gap-2 text-left min-w-0"
                    >
                      <span className="text-[10px] text-zinc-500 font-medium truncate">
                        {session.projectName}
                      </span>
                      <span className="text-[10px] text-zinc-600 shrink-0">
                        {formatTime(session.timestamp)}
                      </span>
                    </button>
                    {onToggleFavorite && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(session.id);
                        }}
                        className={`ml-2 shrink-0 transition-colors ${
                          favorited
                            ? "text-yellow-500 hover:text-yellow-400"
                            : "text-zinc-600 hover:text-zinc-400"
                        }`}
                        title={favorited ? "Remove from favorites" : "Add to favorites"}
                      >
                        <svg
                          className="w-4 h-4"
                          fill={favorited ? "currentColor" : "none"}
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"
                          />
                        </svg>
                      </button>
                    )}
                  </div>
                  <button
                    onClick={() => onSelectSession(session.id)}
                    className="w-full text-left"
                  >
                    <p className="text-[12px] text-zinc-300 leading-snug line-clamp-2 break-words">
                      {session.display}
                    </p>
                    {matchContext && (
                      <p className="text-[11px] text-zinc-500 leading-snug line-clamp-2 break-words mt-1 italic">
                        {matchContext}
                      </p>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="px-3 py-2 border-t border-zinc-800/60">
        <div className="text-[10px] text-zinc-600 text-center">
          {searchResults !== null
            ? `${displaySessions.length} result${displaySessions.length !== 1 ? "s" : ""}`
            : `${sessions.length} session${sessions.length !== 1 ? "s" : ""}`}
        </div>
      </div>
    </div>
  );
});

export default SessionList;
