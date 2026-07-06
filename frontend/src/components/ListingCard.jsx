import { Bookmark, ExternalLink, MapPin, Share2, Shield, Train, Compass, Info, MessageSquare } from "lucide-react";
import { useState } from "react";

export default function ListingCard({ listing, onSave, onUnsave, isSaved, onOpenMap, onViewDetails, onShareToChat }) {
  const [copied, setCopied] = useState(false);

  const formattedRent = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(listing.rent);

  const handleShare = () => {
    navigator.clipboard.writeText(listing.listing_url || window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getScoreColor = (score) => {
    if (score >= 90) return "text-emerald-700 bg-emerald-50 border-emerald-100";
    if (score >= 75) return "text-indigo-750 bg-indigo-50 border-indigo-100";
    return "text-amber-700 bg-amber-50 border-amber-100";
  };

  // Assign background colors to simulate categories like in the screenshot
  const cardBgColors = [
    "bg-emerald-50/20 border-emerald-100/50",
    "bg-pink-50/20 border-pink-100/50",
    "bg-amber-50/20 border-amber-100/50"
  ];
  // Simple deterministic picker based on length
  const bgStyle = cardBgColors[(listing.title || "").length % cardBgColors.length];

  return (
    <div className={`clean-panel p-6 flex flex-col md:flex-row gap-6 mb-6 ${bgStyle}`}>

      {/* Property Thumbnail */}
      <div className="relative w-full md:w-56 h-40 rounded-xl overflow-hidden bg-slate-100 flex-shrink-0 border border-slate-200/60 shadow-sm">
        <img
          src={listing.image_url || "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=800&q=80"}
          alt={listing.title}
          className="w-full h-full object-cover"
        />

        {/* Source Badge */}
        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 text-[9px] font-bold bg-white/95 text-slate-700 border border-slate-200/80 rounded shadow flex items-center gap-1">
          <Shield className="h-3 w-3 text-indigo-600" />
          {listing.source_website || "Listing"}
        </span>

        {/* Save button */}
        <button
          onClick={() => isSaved ? onUnsave(listing.id) : onSave(listing)}
          className={`absolute top-2.5 right-2.5 p-1.5 rounded-lg border backdrop-blur-md transition-colors ${isSaved
              ? "bg-red-500 border-red-500 text-white"
              : "bg-white/80 border-slate-200 text-slate-500 hover:text-slate-800"
            }`}
        >
          <Bookmark className="h-3.5 w-3.5 fill-current" />
        </button>
      </div>

      {/* Property details */}
      <div className="flex-1 flex flex-col justify-between">
        <div>
          {/* Title Row */}
          <div className="flex justify-between items-start gap-4 mb-2">
            <div>
              <h3 className="text-lg font-bold text-slate-900 tracking-tight">{listing.title}</h3>
              <p className="text-xs text-slate-500 flex items-center gap-1 mt-1 font-light">
                <MapPin className="h-3 w-3 text-indigo-500" />
                {listing.locality}, {listing.city}
              </p>
            </div>
            <div className="text-right">
              <span className="text-xl font-extrabold text-indigo-600 font-mono">{formattedRent}</span>
              <span className="text-[9px] text-slate-400 block uppercase font-bold tracking-wider">/ month</span>
            </div>
          </div>

          {/* Configuration badges */}
          <div className="flex flex-wrap gap-1.5 mb-4">
            {[`🏠 ${listing.bhk} BHK`, `🪑 ${listing.furnishing}`, `📅 ${listing.availability}`].map((badge, idx) => (
              <span key={idx} className="px-2 py-0.5 bg-white border border-slate-200 rounded text-[10px] text-slate-600 font-semibold shadow-sm">
                {badge}
              </span>
            ))}
          </div>

          {/* AI Concierge Insight Box */}
          <div className="p-4 bg-white/80 border border-slate-200/60 rounded-xl mb-4 shadow-sm">
            <div className="flex justify-between items-center mb-2">
              <span className="text-[10px] font-bold text-slate-800 tracking-wider uppercase flex items-center gap-1">
                <Info className="h-3.5 w-3.5 text-indigo-600" />
                AI Recommendation Review
              </span>
              <span className={`px-2.5 py-0.5 rounded font-bold text-[9px] border ${getScoreColor(listing.match_score)}`}>
                Match: {listing.match_score}%
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed font-light mb-3">
              {listing.ai_explanation}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[11px] font-medium text-slate-700">
              {(listing.match_reasons || []).map((reason, i) => (
                <div key={i} className="flex items-center gap-1.5">
                  <span className="text-indigo-600">✓</span>
                  {reason}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Action button bar */}
        <div className="flex justify-between items-center border-t border-slate-100 pt-4 mt-2">
          <button
            onClick={() => onOpenMap(listing)}
            className="text-[10px] font-bold text-indigo-600 hover:text-indigo-700 tracking-wider uppercase flex items-center gap-1.5"
          >
            🗺️ Open system map & landmarks
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onShareToChat && onShareToChat(listing)}
              className="p-2 bg-white border border-slate-250 hover:bg-slate-50 text-indigo-600 hover:text-indigo-800 rounded-lg transition-colors flex items-center gap-1 text-[11px] cursor-pointer"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              Send to Chat
            </button>
            <button
              onClick={handleShare}
              className="p-2 bg-white border border-slate-250 hover:bg-slate-50 text-slate-500 hover:text-slate-800 rounded-lg transition-colors flex items-center gap-1 text-[11px] cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5" />
              {copied ? "Copied" : "Share"}
            </button>
            {listing.source_website === "NestMatch Direct" ? (
              <button
                onClick={() => onViewDetails && onViewDetails(listing)}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-xs transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                View Details
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            ) : (
              <a
                href={listing.listing_url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold text-xs transition-colors flex items-center gap-1.5 shadow-sm"
              >
                View Listing
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        </div>
      </div>

    </div>
  );
}
