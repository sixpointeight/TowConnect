import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Star, CheckCircle2, ExternalLink, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { GoogleBusinessReviewsResponse } from "@shared/types/maps";

const GOOGLE_MAPS_FALLBACK_URL =
  "https://www.google.com/maps/search/?api=1&query=501+Towing+%26+Roadside+600+S+East+St+Benton+AR+72015";

export default function ReviewsSection() {
  const [sort, setSort] = useState<"most_relevant" | "newest">("most_relevant");

  const { data, isLoading, isError } = useQuery<GoogleBusinessReviewsResponse>({
    queryKey: ["/api/maps/reviews", sort],
    queryFn: async () => {
      const res = await fetch(`/api/maps/reviews?sort=${sort}`, {
        headers: {
          Accept: "application/json",
        },
      });
      const contentType = res.headers.get("content-type") || "";
      if (!res.ok || !contentType.includes("application/json")) {
        const err = contentType.includes("application/json")
          ? await res.json().catch(() => ({}))
          : {};
        throw new Error(err.error || "Unable to load Google reviews");
      }
      return res.json();
    },
    staleTime: 1000 * 60 * 30, // 30 minutes
    retry: 1,
  });

  const reviewsWithText =
    data?.reviews?.filter((rev) => rev.text && rev.text.trim().length > 0) || [];
  const displayedReviews =
    reviewsWithText.length > 0 ? reviewsWithText : data?.reviews || [];

  const mapsUrl = data?.googleMapsUrl || GOOGLE_MAPS_FALLBACK_URL;

  return (
    <section className="py-20 bg-muted/20 relative" id="reviews" data-testid="section-reviews">
      <div className="container mx-auto px-4">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-12">
          <Badge
            variant="outline"
            className="mb-3 px-3 py-1 text-xs font-semibold border-amber-500/40 text-amber-500"
          >
            <Star className="h-3.5 w-3.5 mr-1 fill-amber-500 text-amber-500" />
            Google Business Profile Reviews
          </Badge>
          <h2 className="text-3xl md:text-4xl lg:text-5xl font-extrabold tracking-tight mb-4 text-foreground">
            Real Feedback from <span className="text-gradient-accent">Central Arkansas</span> Drivers
          </h2>
          <p className="text-base md:text-lg text-muted-foreground leading-relaxed">
            Live customer reviews pulled directly from our Google Business listing for 501 Towing &amp; Roadside in Benton, AR.
          </p>

          {/* Live Rating Summary Box */}
          {isLoading ? (
            <div className="mt-6 flex justify-center">
              <Skeleton className="h-10 w-72 rounded-full" />
            </div>
          ) : data && data.userRatingsTotal > 0 ? (
            <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
              <div className="inline-flex items-center gap-3 px-4 py-2 rounded-full glass-card border border-border/60">
                <div className="flex text-amber-400" aria-label={`${data.rating} out of 5 stars`}>
                  {[...Array(5)].map((_, i) => (
                    <Star
                      key={i}
                      className={`h-4 w-4 ${
                        i < Math.round(data.rating)
                          ? "fill-amber-400 text-amber-400"
                          : "text-muted-foreground/40"
                      }`}
                    />
                  ))}
                </div>
                <span className="text-sm font-black text-foreground">
                  {data.rating.toFixed(1)} / 5.0 on Google
                </span>
                <span className="text-xs text-muted-foreground">
                  • {data.userRatingsTotal.toLocaleString()} Google Reviews
                </span>
              </div>

              <div className="inline-flex items-center gap-1 rounded-full bg-muted/60 p-1 border border-border/60 text-xs">
                <button
                  type="button"
                  onClick={() => setSort("most_relevant")}
                  className={`px-3 py-1 rounded-full font-semibold transition-colors ${
                    sort === "most_relevant"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Most Relevant
                </button>
                <button
                  type="button"
                  onClick={() => setSort("newest")}
                  className={`px-3 py-1 rounded-full font-semibold transition-colors ${
                    sort === "newest"
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Newest
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Loading Skeletons */}
        {isLoading && (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
            {[...Array(3)].map((_, idx) => (
              <div
                key={idx}
                className="glass-card rounded-2xl p-6 border border-border/70 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-3 w-16" />
                </div>
                <div className="space-y-2">
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-5/6" />
                  <Skeleton className="h-3 w-4/6" />
                </div>
                <div className="pt-4 border-t border-border/60 flex items-center gap-3">
                  <Skeleton className="h-8 w-8 rounded-full" />
                  <div className="space-y-1.5">
                    <Skeleton className="h-3 w-28" />
                    <Skeleton className="h-2.5 w-20" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Live Google Reviews Grid */}
        {!isLoading && !isError && displayedReviews.length > 0 && (
          <>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
              {displayedReviews.map((rev, idx) => (
                <div
                  key={`${rev.authorName}-${rev.time}-${idx}`}
                  className="glass-card rounded-2xl p-6 border border-border/70 flex flex-col justify-between hover:border-accent/40 transition-all shadow-md"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex text-amber-400" aria-label={`${rev.rating} out of 5 stars`}>
                        {[...Array(5)].map((_, i) => (
                          <Star
                            key={i}
                            className={`h-3.5 w-3.5 ${
                              i < rev.rating
                                ? "fill-amber-400 text-amber-400"
                                : "text-muted-foreground/30"
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[11px] font-semibold text-muted-foreground">
                        {rev.relativeTimeDescription}
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm text-foreground leading-relaxed mb-4 italic">
                      {rev.text ? `"${rev.text}"` : `Rated ${rev.rating} out of 5 stars on Google.`}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-border/60 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {rev.profilePhotoUrl ? (
                        <img
                          src={rev.profilePhotoUrl}
                          alt={rev.authorName}
                          className="h-8 w-8 rounded-full object-cover flex-shrink-0 border border-border/60"
                          referrerPolicy="no-referrer"
                          loading="lazy"
                        />
                      ) : (
                        <div className="h-8 w-8 rounded-full bg-primary/15 text-primary font-bold text-xs flex items-center justify-center flex-shrink-0">
                          {rev.authorName.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="text-xs font-bold text-foreground flex items-center gap-1 truncate">
                          <span className="truncate">{rev.authorName}</span>
                          <span title="Verified Google Review">
                            <CheckCircle2 className="h-3 w-3 text-emerald-500 flex-shrink-0" />
                          </span>
                        </h3>
                        <p className="text-[11px] text-muted-foreground">Google Review</p>
                      </div>
                    </div>

                    {rev.authorUrl && (
                      <a
                        href={rev.authorUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-semibold text-accent hover:underline flex items-center gap-1 flex-shrink-0"
                      >
                        View
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-10 text-center">
              <Button asChild variant="outline" className="rounded-xl text-xs font-bold">
                <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
                  <MapPin className="h-3.5 w-3.5 mr-1.5 text-accent" />
                  Read All Google Reviews &amp; Leave Feedback
                  <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
                </a>
              </Button>
            </div>
          </>
        )}

        {/* Graceful Fallback if API Key Pending / Unavailable */}
        {!isLoading && (isError || displayedReviews.length === 0) && (
          <div className="max-w-xl mx-auto glass-card rounded-2xl p-8 border border-border/70 text-center space-y-4">
            <div className="inline-flex items-center justify-center p-3 rounded-full bg-amber-500/10 text-amber-500">
              <MapPin className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-bold text-foreground">
              View Our Live Google Business Reviews
            </h3>
            <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
              Live Google reviews will appear here automatically once the Google Maps Places API key is connected. You can also read our latest customer reviews directly on Google Maps.
            </p>
            <Button asChild className="bg-accent hover:bg-accent/90 text-accent-foreground font-bold rounded-xl text-xs">
              <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
                Open 501 Towing on Google Maps
                <ExternalLink className="h-3.5 w-3.5 ml-1.5" />
              </a>
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
