import React from "react";
import { useImageStream } from "../utils/imagestream"; // <-- keep this

function LiveFrame({ title, src }) {
    

  const has = !!src;
  return (
    <div className="rounded-2xl overflow-hidden border shadow-md bg-gray-900">
      <div className="relative">
        {has ? (
          <img
            src={src}
            alt={title}
            className="w-full h-44 object-cover opacity-90"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src =
                "data:image/svg+xml;utf8," +
                encodeURIComponent(
                  `<svg xmlns='http://www.w3.org/2000/svg' width='600' height='200'><rect width='100%' height='100%' fill='#111'/><text x='50%' y='50%' fill='#888' font-family='Arial' font-size='14' text-anchor='middle' dominant-baseline='middle'>No stream</text></svg>`
                );
            }}
          />
        ) : (
          <div className="w-full h-44 grid place-items-center bg-gray-900">
            <div className="h-10 w-32 rounded-md border-2 border-dashed border-gray-600 grid place-items-center">
              <span className="text-[10px] uppercase tracking-wider text-gray-500">No stream</span>
            </div>
          </div>
        )}
        <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 to-transparent p-3">
          <p className="text-white/90 text-sm font-medium">{title}</p>
        </div>
      </div>
    </div>
  );
}
export default function LiveTilesDisplay({ titles }) {
  const { frames, error, refresh, lastUpdated } = useImageStream();
  return (
    <>
      <div className="mb-2 flex items-center justify-between">
        <div className="text-xs text-gray-500">
          {lastUpdated ? `Updated: ${new Date(lastUpdated).toLocaleTimeString()}` : ""}
        </div>
        <button
          onClick={refresh}
          className="text-xs px-3 py-1 rounded-md bg-sky-600 text-white hover:bg-sky-700 transition"
          title="Refresh live streams now"
        >
          Refresh Streams
        </button>
      </div>

      {error && (
        <div className="mb-3 px-3 py-2 rounded-md bg-red-50 text-red-700 text-sm border">
          Failed to load stream snapshots: {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {titles.map((t, i) => (
          <LiveFrame key={t} title={t} src={frames[i]} />
        ))}
      </div>
    </>
  );
}