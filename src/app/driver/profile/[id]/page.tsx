"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { doc, getDoc, collection, query, where, getDocs, setDoc, deleteDoc, updateDoc, increment, orderBy, serverTimestamp, Timestamp } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { Loader2, ArrowLeft, Star, MapPin, Car, Phone, ShieldOff, Heart, MessageCircle, AlertTriangle, Flag, Eye, Trash2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { toast } from "react-hot-toast";
import ChatButton from "@/components/ChatButton";
import { getVIPBadge } from "@/lib/constants";
import PassengerServicesModal from "@/components/PassengerServicesModal";
import ReportUserOverlay from "@/components/ReportUserOverlay";
import ImageViewerOverlay from "@/components/ImageViewerOverlay";
import HireContactOverlay from "@/components/HireContactOverlay";

interface DriverReview {
  id: string;
  reviewerId: string;
  userName: string;
  userImage: string | null;
  rating: number;
  comment: string;
  createdAt: Timestamp | Date | null;
}

export default function DriverProfilePage() {
  const params = useParams();
  const driverId = params.id as string;
  const router = useRouter();
  const { user, profile, signInWithGoogle } = useAuth();
  const searchParams = useSearchParams();
  const autoOpenChat = searchParams.get("chat") === "open";

  const [driver, setDriver] = useState<any>(null);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [reviews, setReviews] = useState<DriverReview[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [newReviewRating, setNewReviewRating] = useState(0);
  const [newReviewComment, setNewReviewComment] = useState("");
  const [showRatingWarning, setShowRatingWarning] = useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [deletingReview, setDeletingReview] = useState(false);
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isFavorited, setIsFavorited] = useState(false);
  const [isTogglingFavorite, setIsTogglingFavorite] = useState(false);
  const [viewingServicesFor, setViewingServicesFor] = useState<{ id: string, name: string } | null>(null);
  const [showContactOverlayFor, setShowContactOverlayFor] = useState<{ id: string, name: string } | null>(null);
  const [showReportOverlay, setShowReportOverlay] = useState(false);
  const [viewerState, setViewerState] = useState<{ isOpen: boolean; images: string[]; initialIndex: number; singleMode: boolean }>({ isOpen: false, images: [], initialIndex: 0, singleMode: false });
  const [imageViewerLoadingId, setImageViewerLoadingId] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const fetchDriverAndVehicles = async () => {
      try {
        const dRes = await fetch(`/api/driver?id=${encodeURIComponent(driverId)}`);
        if (dRes.ok) {
          const dJson = await dRes.json();
          if (dJson.success && dJson.driver) {
            setDriver(dJson.driver);
          }
        }

        const res = await fetch(`/api/vehicles?driverId=${encodeURIComponent(driverId)}`);
        if (res.ok) {
          const json = await res.json();
          const fetchedVehicles = json.vehicles || [];
          const vData = fetchedVehicles.filter((v: any) => !v.isSuspendedByLimit);
          setVehicles(vData);
        } else {
          console.error("Failed to fetch vehicles from API");
        }

        // We remove the favorite check from here because user auth might not be resolved yet
      } catch (err) {
        console.error("Error fetching driver profile:", err);
      } finally {
        setLoading(false);
      }
    };

    if (driverId) {
      fetchDriverAndVehicles();
    }
  }, [driverId]);

  // Separate useEffect for checking favorite status when user auth resolves
  useEffect(() => {
    const fetchFavoriteStatus = async () => {
      if (user && driverId) {
        try {
          const favRef = doc(db, "users", user.uid, "favorites", driverId);
          const favSnap = await getDoc(favRef);
          setIsFavorited(favSnap.exists());
        } catch (error) {
          console.error("Error checking favorite status:", error);
        }
      }
    };

    fetchFavoriteStatus();
  }, [user, driverId]);

  useEffect(() => {
    const fetchReviews = async () => {
      setLoadingReviews(true);
      try {
        const reviewsQuery = query(
          collection(db, "driverReviews", driverId, "reviews"),
          orderBy("createdAt", "desc")
        );
        const snapshot = await getDocs(reviewsQuery);
        setReviews(snapshot.docs.map((reviewDoc) => {
          const data = reviewDoc.data();
          return {
            id: reviewDoc.id,
            reviewerId: typeof data.reviewerId === "string" ? data.reviewerId : reviewDoc.id,
            userName: typeof data.userName === "string" ? data.userName : "Customer",
            userImage: typeof data.userImage === "string" ? data.userImage : null,
            rating: typeof data.rating === "number" ? data.rating : 0,
            comment: typeof data.comment === "string" ? data.comment : "",
            createdAt: data.createdAt instanceof Timestamp ? data.createdAt : null,
          };
        }));
      } catch (error) {
        console.error("Error fetching driver reviews:", error);
        toast.error("Unable to load driver reviews.");
      } finally {
        setLoadingReviews(false);
      }
    };

    if (driverId) {
      fetchReviews();
    }
  }, [driverId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-12 h-12 text-brand-primary animate-spin" />
      </div>
    );
  }

  if (!driver) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4">
        <h1 className="text-2xl font-bold mb-4">Driver Not Found</h1>
        <button onClick={() => router.back()} className="text-brand-primary hover:underline">
          Go Back
        </button>
      </div>
    );
  }

  if (driver.isDisabled) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 text-center">
        <AlertTriangle className="w-16 h-16 text-red-500 mb-4" />
        <h1 className="text-2xl font-bold mb-2">Account Suspended</h1>
        <p className="text-foreground/70 mb-6">This driver account has been suspended.</p>
        <button onClick={() => router.back()} className="px-6 py-2 bg-brand-primary text-white rounded-xl hover:bg-brand-primary/90 transition-colors">
          Go Back
        </button>
      </div>
    );
  }

  const averageRating = reviews.length
    ? reviews.reduce((total, review) => total + review.rating, 0) / reviews.length
    : 0;
  const renderStars = (rating: number, size = "w-4 h-4 md:w-5 md:h-5") => (
    Array.from({ length: 5 }).map((_, i) => {
      const fillPercent = Math.max(0, Math.min(1, rating - i)) * 100;
      return (
        <span key={i} className={`relative inline-flex ${size}`}>
          <Star className="absolute inset-0 h-full w-full text-foreground/20" />
          <span
            className="absolute inset-0 overflow-hidden"
            style={{ clipPath: `inset(0 ${100 - fillPercent}% 0 0)` }}
          >
            <Star className="h-full w-full text-yellow-500 fill-yellow-500" />
          </span>
        </span>
      );
    })
  );

  const submitReview = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const comment = newReviewComment.trim();
    if (!user) return;
    if (newReviewRating < 1 || newReviewRating > 5) {
      setShowRatingWarning(true);
      return;
    }
    if (!comment || comment.length > 1000 || reviews.some((review) => review.id === user.uid)) return;

    setShowRatingWarning(false);
    setIsSubmittingReview(true);
    try {
      const displayName = [profile?.firstName, profile?.lastName].filter(Boolean).join(" ");
      const reviewerName = profile?.username || displayName || user.displayName || "Customer";
      const reviewerImage = profile?.displayImage || user.photoURL || null;
      await setDoc(doc(db, "driverReviews", driverId, "reviews", user.uid), {
        reviewerId: user.uid,
        userName: reviewerName,
        userImage: reviewerImage,
        rating: newReviewRating,
        comment,
        createdAt: serverTimestamp(),
      });
      setReviews((current) => [{
        id: user.uid,
        reviewerId: user.uid,
        userName: reviewerName,
        userImage: reviewerImage,
        rating: newReviewRating,
        comment,
        createdAt: new Date(),
      }, ...current]);
      setNewReviewComment("");
      setNewReviewRating(0);
      toast.success("Your review has been posted.");
    } catch (error) {
      console.error("Error submitting driver review:", error);
      toast.error("Unable to post your review. You may have already reviewed this driver.");
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const requestDeleteReview = () => {
    if (!user || !reviews.some((review) => review.id === user.uid)) return;
    setShowDeleteConfirmation(true);
  };

  const removeReview = async () => {
    if (!user || !reviews.some((review) => review.id === user.uid)) return;
    setDeletingReview(true);
    try {
      await deleteDoc(doc(db, "driverReviews", driverId, "reviews", user.uid));
      setReviews((current) => current.filter((review) => review.id !== user.uid));
      setShowDeleteConfirmation(false);
      toast.success("Your review has been deleted.");
    } catch (error) {
      console.error("Error deleting driver review:", error);
      toast.error("Unable to delete your review.");
    } finally {
      setDeletingReview(false);
    }
  };

  const hasActiveTicket = driver.ticketExpiry ? new Date(driver.ticketExpiry) > new Date() : false;
  const isOwnProfile = user?.uid === driverId;
  const userReview = user ? reviews.find((review) => review.id === user.uid) : null;

  const toggleFavorite = async () => {
    if (!user) {
      toast.error("Please sign in to like this driver");
      try {
        await signInWithGoogle();
      } catch (err) {
        console.error("Login failed:", err);
      }
      return;
    }

    try {
      setIsTogglingFavorite(true);
      const favRef = doc(db, "users", user.uid, "favorites", driverId);
      const driverRef = doc(db, "users", driverId);

      if (isFavorited) {
        await deleteDoc(favRef);
        await updateDoc(driverRef, { favoriteCount: increment(-1) });
        setDriver({ ...driver, favoriteCount: Math.max(0, (driver.favoriteCount || 0) - 1) });
        setIsFavorited(false);
        toast.success("Removed from favorites");
      } else {
        await setDoc(favRef, { favoritedAt: new Date().toISOString() });
        await updateDoc(driverRef, { favoriteCount: increment(1) });
        setDriver({ ...driver, favoriteCount: (driver.favoriteCount || 0) + 1 });
        setIsFavorited(true);
        toast.success("Added to favorites");
      }
    } catch (error) {
      console.error("Error toggling favorite:", error);
      toast.error("Failed to update favorites");
    } finally {
      setIsTogglingFavorite(false);
    }
  };

  return (
    <div className="min-h-screen bg-background pt-6 pb-24 px-4 md:p-12 relative overflow-hidden">
      <div className="absolute top-[-10%] right-[-10%] w-[40rem] h-[40rem] bg-brand-primary/10 rounded-full blur-3xl pointer-events-none"></div>

      <div className="max-w-4xl mx-auto z-10 relative">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.back()}
              className="p-2 md:p-3 bg-card-bg hover:bg-card-border border border-card-border rounded-full transition-colors shadow-sm"
            >
              <ArrowLeft className="w-4 h-4 md:w-6 md:h-6" />
            </button>
            <h1 className="text-2xl md:text-3xl font-bold">Driver Profile</h1>
          </div>

          {user && !isOwnProfile && (
            <button
              onClick={() => setShowReportOverlay(true)}
              className="text-[10px] font-medium text-red-600 dark:text-red-400 hover:text-red-700 hover:underline flex items-center gap-1 transition-colors bg-red-100 dark:bg-red-900/30 px-3 py-1.5 rounded-full border border-red-200 dark:border-red-800/50"
              title="Report Driver"
            >
              <Flag className="w-3 h-3" />
              Report
            </button>
          )}
        </div>

        <div className="mx-4 glass-panel rounded-3xl p-5 md:p-8 mb-8 flex flex-col md:flex-row gap-4 md:gap-8 items-center md:items-start text-center md:text-left">
          <div className="relative w-24 h-24 md:w-48 md:h-48 flex-shrink-0">
            {getVIPBadge(driver.vipStars) && (
              <div className={`absolute -top-2 -right-2 z-10 px-2 py-1 rounded-full text-[10px] md:text-xs font-bold uppercase tracking-wider shadow-lg ${getVIPBadge(driver.vipStars)?.colorClass}`}>
                {getVIPBadge(driver.vipStars)?.tag}
              </div>
            )}
            <div className="w-full h-full rounded-full overflow-hidden border-4 border-brand-primary/20 bg-card-border shadow-xl">
              {driver.displayImage ? (
                <img src={driver.displayImage} alt={driver.username} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-brand-primary/10 text-brand-primary font-bold text-5xl uppercase">
                  {driver.username?.charAt(0) || driver.firstName?.charAt(0) || "D"}
                </div>
              )}
            </div>
          </div>

          <div className="flex-1">
            <h2 className="text-xl md:text-4xl font-bold mb-1 md:mb-2 flex flex-wrap items-center justify-center md:justify-start gap-2 md:gap-3">
              {driver.username || driver.firstName}
              {driver.vipStars >= 1 && driver.vipStars < 5 && (
                <span title="VIP Member"><Star className="w-5 h-5 md:w-6 md:h-6 text-amber-500 fill-amber-500" /></span>
              )}
              {driver.vipStars === 5 && (
                <span className="flex items-center gap-1.5 md:gap-2 text-[10px] md:text-xs font-black text-amber-500 bg-gradient-to-br from-slate-900 to-black px-3 py-1 rounded-full border border-slate-700 shadow-md uppercase tracking-wider">
                  ULTIMATE VIP <Star className="w-3 h-3 md:w-4 md:h-4 fill-amber-500" />
                </span>
              )}
            </h2>
            {(driver.firstName || driver.middleName || driver.lastName) && (
              <p className="-mt-2 mb-2 text-xs md:text-sm font-semibold text-gray-500 dark:text-gray-400">
                {[driver.firstName, driver.middleName, driver.lastName]
                  .filter(Boolean)
                  .map((namePart: string) => namePart.charAt(0).toUpperCase() + namePart.slice(1).toLowerCase())
                  .join(" ")}
              </p>
            )}

            <div className="flex flex-col items-center md:items-start bg-card-border/50 px-4 py-2 rounded-xl mb-4 w-max mx-auto md:mx-0 shadow-inner">
              <div className="flex items-center gap-1">
                {renderStars(averageRating)}
                <span className="ml-1.5 md:ml-2 font-bold text-xs md:text-sm text-brand-primary">
                  {reviews.length ? averageRating.toFixed(1) : "No Ratings"}
                </span>
              </div>
              <span className="text-[10px] text-foreground/60 font-medium text-center md:text-left">
                {reviews.length} customer {reviews.length === 1 ? "review" : "reviews"} · {driver.jobsWon || 0} jobs won
              </span>
            </div>

            <div className="space-y-3 mb-4 md:mb-6">
              <div className="flex items-center justify-center md:justify-start gap-2 text-sm md:text-base text-foreground/80">
                <MapPin className="w-5 h-5 text-brand-primary" />
                <span>{driver.operatingCity || "City not set"}, {driver.operatingState || "State not set"}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 md:gap-3 mt-4">
              {!user ? (
                <button
                  onClick={() => toast.error("Please login to view contact")}
                  className="inline-flex items-center gap-1.5 md:gap-2 px-3 py-2 md:px-5 md:py-3 bg-gray-100 dark:bg-gray-800/50 text-foreground/60 font-medium rounded-xl border border-gray-200 dark:border-gray-700 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors cursor-pointer shadow-sm"
                >
                  <Phone className="w-3.5 h-3.5 md:w-4 md:h-4 opacity-70" />
                  <span className="text-xs md:text-sm">Login to View Phone Number</span>
                </button>
              ) : !driver.hasContactAccess ? (
                <div className="inline-flex items-center gap-1.5 md:gap-2 px-3 py-2 md:px-5 md:py-3 bg-gray-100 dark:bg-gray-800/50 text-foreground/50 font-medium rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm cursor-not-allowed">
                  <ShieldOff className="w-3.5 h-3.5 md:w-4 md:h-4" />
                  <span className="text-xs md:text-sm">Phone Number Hidden</span>
                </div>
              ) : driver.phone ? (
                <>
                  <a
                    href={`tel:${driver.phone}`}
                    className="inline-flex items-center justify-center gap-1.5 md:gap-2 px-3 py-2 md:px-6 md:py-3 text-sm md:text-base bg-brand-primary text-white font-bold rounded-xl shadow-lg hover:bg-brand-primary/90 transition-all hover:scale-105"
                    title="Call Driver"
                  >
                    <Phone className="w-5 h-5" />
                    <span className="hidden md:inline">Call Driver</span>
                  </a>

                  {driver.whatsappEnabled && (
                    <a
                      href={`https://wa.me/${driver.phone.startsWith('0') ? '234' + driver.phone.substring(1) : driver.phone.replace('+', '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 md:gap-2 px-3 py-2 md:px-6 md:py-3 text-sm md:text-base bg-[#25D366] text-white font-bold rounded-xl shadow-lg hover:bg-[#128C7E] transition-all hover:scale-105"
                      title="WhatsApp"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 fill-current" viewBox="0 0 24 24"><path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.347-.272.272-1.04 1.016-1.04 2.479 0 1.463 1.065 2.876 1.213 3.074.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" /></svg>
                      <span className="hidden md:inline">WhatsApp</span>
                    </a>
                  )}
                </>
              ) : (
                <div className="inline-flex items-center gap-1.5 md:gap-2 px-3 py-2 md:px-5 md:py-3 bg-gray-100 dark:bg-gray-800/50 text-foreground/50 font-medium rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm cursor-not-allowed">
                  <Phone className="w-3.5 h-3.5 md:w-4 md:h-4 opacity-50" />
                  <span className="text-xs md:text-sm">No Phone Number</span>
                </div>
              )}

              {!isOwnProfile && (
                <button
                  onClick={toggleFavorite}
                  disabled={isTogglingFavorite}
                  className={`inline-flex items-center justify-center gap-1.5 md:gap-2 px-3 py-2 md:px-4 md:py-3 rounded-xl border transition-all ${isFavorited
                    ? "bg-rose-50 border-rose-200 text-rose-500 dark:bg-rose-500/10 dark:border-rose-500/20"
                    : "bg-card-bg border-card-border hover:bg-card-border"
                    }`}
                >
                  <Heart className={`w-4 h-4 md:w-5 md:h-5 ${isFavorited ? "fill-current" : ""}`} />
                  <span className="font-bold text-sm md:text-base">{driver.favoriteCount || 0}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        <h3 className="text-xl md:text-2xl font-bold mb-6 flex items-center gap-2">
          <Car className="text-brand-secondary" /> Driver&apos;s Vehicles
        </h3>

        {vehicles.length === 0 ? (
          <div className="mx-4 glass-panel p-8 text-center rounded-2xl">
            <p className="text-foreground/60">This driver doesn&apos;t have any approved vehicles yet.</p>
          </div>
        ) : (
          <div className="mx-4 grid grid-cols-1 md:grid-cols-2 gap-6">
            {vehicles.map(v => (
              <div key={v.id} className="glass-panel rounded-2xl overflow-hidden group hover:shadow-xl hover:shadow-brand-secondary/10 transition-all duration-300 flex flex-col">
                <div className="h-40 md:h-48 w-full bg-card-border relative overflow-hidden">
                  {(() => {
                    const thumbUrl = v.images?.front || v.images?.side || v.images?.exterior || (v.images ? Object.values(v.images).filter(Boolean)[0] : null);
                    return thumbUrl ? (
                      <img
                        src={thumbUrl as string}
                        alt={`${v.details.make} ${v.details.model}`}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-foreground/30">
                        <Car className="w-12 h-12" />
                      </div>
                    );
                  })()}
                  <div className="absolute top-2 right-2 md:top-4 md:right-4 bg-black/60 backdrop-blur-md px-2 py-0.5 md:px-3 md:py-1 rounded-full text-[10px] md:text-xs font-bold shadow-sm text-white border border-white/10 capitalize">
                    {v.category}
                  </div>
                  {/* View Full Image Button Overlay */}
                  <button
                    onClick={() => {
                      setImageViewerLoadingId(v.id);
                      setTimeout(() => {
                        const allImages = [
                          ...(v.images ? Object.values(v.images).filter(Boolean) as string[] : []),
                          ...(v.documents ? Object.values(v.documents) as string[] : [])
                        ];
                        setViewerState({
                          isOpen: true,
                          images: allImages.length > 0 ? allImages : [""],
                          initialIndex: 0,
                          singleMode: false
                        });
                        setImageViewerLoadingId(null);
                      }, 800);
                    }}
                    className="absolute bottom-2 right-2 md:bottom-4 md:right-4 bg-black/60 hover:bg-black/80 backdrop-blur-md text-white px-3 py-1.5 rounded-full text-[10px] md:text-xs font-bold flex items-center gap-1.5 opacity-100 md:opacity-0 group-hover:opacity-100 transition-all border border-white/10"
                  >
                    {imageViewerLoadingId === v.id ? (
                      <><Loader2 className="w-3 h-3 md:w-4 md:h-4 animate-spin" /> Loading...</>
                    ) : (
                      <><Eye className="w-3 h-3 md:w-4 md:h-4" /> View Full Image</>
                    )}
                  </button>
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <h3 className="text-lg font-bold mb-1 truncate">{v.details.make} {v.details.model}</h3>
                  <div className="text-[10px] md:text-sm text-foreground/60 mb-4 border-b border-card-border pb-4 flex flex-wrap gap-x-2 gap-y-1 items-center leading-tight">
                    <span>Yr: {v.details.year}</span> 
                    {v.details.color && (
                      <>
                        <span className="opacity-50">•</span> <span className="capitalize">{v.details.color}</span>
                      </>
                    )}
                    <span className="opacity-50">•</span> <span>Seats: {v.details.seats}</span> <span className="opacity-50">•</span> <span>AC: {v.details.ac ? "Yes" : "No"}</span>
                  </div>

                  <div className="mt-auto flex gap-2">
                    {!isOwnProfile && (
                      <button 
                        onClick={() => {
                          if (v.isApproved === false) {
                            toast.error("This driver's vehicle is currently under security review and cannot be booked right now.");
                            return;
                          }
                          setShowContactOverlayFor({ id: v.id, name: `${v.details.make} ${v.details.model}` });
                        }}
                        className="flex-1 py-3 text-[10px] md:text-sm bg-brand-secondary/10 hover:bg-brand-secondary text-brand-secondary hover:text-white font-medium rounded-xl transition-colors"
                      >
                        Request Ride
                      </button>
                    )}
                    <button
                      onClick={() => {
                        if (v.isApproved === false) {
                          toast.error("This driver's vehicle is currently under security review and cannot provide services right now.");
                          return;
                        }
                        setViewingServicesFor({ id: v.id, name: `${v.details.make} ${v.details.model}` });
                      }}
                      className={`${isOwnProfile ? "w-full" : "flex-1"} py-3 text-[10px] md:text-sm bg-brand-primary/10 hover:bg-brand-primary text-brand-primary hover:text-white font-medium rounded-xl transition-colors`}
                    >
                      Services
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        <hr className="mx-4 my-8 border-gray-300 dark:border-gray-700" />
        <section className="mx-4 mb-8" aria-labelledby="driver-reviews-heading">
          <div className="mb-5">
            <h3 id="driver-reviews-heading" className="text-xl md:text-2xl font-bold">Reviews</h3>
            <p className="max-w-full overflow-x-auto text-xs md:text-sm text-gray-400 dark:text-gray-500 -mt-2 whitespace-nowrap md:whitespace-normal md:overflow-visible">Share your experience to help others choose this driver.</p>
          </div>

          {!isOwnProfile && (
            <div className="mb-6">
              {!user ? (
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="block w-fit px-3 py-2 text-xs md:px-5 md:py-2.5 md:text-base rounded-xl bg-brand-primary text-white font-semibold hover:bg-brand-primary/90 transition-colors"
                >
                  Sign in / Sign up to leave a review
                </button>
              ) : !userReview ? (
                <form onSubmit={submitReview} className="space-y-3">
                  <fieldset>
                    <div className="flex items-center gap-1" role="group" aria-label="Driver rating">
                      {Array.from({ length: 5 }, (_, index) => {
                        const rating = index + 1;
                        return (
                          <button
                            key={rating}
                            type="button"
                            onClick={() => {
                              setNewReviewRating(rating);
                              setShowRatingWarning(false);
                            }}
                            aria-label={`Rate ${rating} out of 5 stars`}
                            aria-pressed={newReviewRating === rating}
                            className="p-1 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-primary"
                          >
                            <Star className={`w-6 h-6 ${rating <= newReviewRating ? "text-yellow-500 fill-yellow-500" : "text-foreground/30"}`} />
                          </button>
                        );
                      })}
                    </div>
                    {newReviewRating === 0 && (
                      <p
                        role={showRatingWarning ? "alert" : undefined}
                        className={`-mt-1 text-[10px] font-medium ${showRatingWarning ? "text-red-600 dark:text-red-400" : "text-foreground/60"}`}
                      >
                        {showRatingWarning ? "Select a star rating to submit your review." : "Rate this driver"}
                      </p>
                    )}
                  </fieldset>
                  <label htmlFor="driver-review-comment" className="block text-sm font-semibold">Your comment</label>
                  <textarea
                    id="driver-review-comment"
                    value={newReviewComment}
                    onChange={(event) => setNewReviewComment(event.target.value)}
                    maxLength={1000}
                    rows={4}
                    required
                    placeholder="How was your experience with this driver?"
                    className="w-full rounded-xl border border-card-border bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/50 resize-y"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-foreground/50">{newReviewComment.length}/1000</span>
                    <button
                      type="submit"
                      disabled={isSubmittingReview || !newReviewComment.trim() || (showRatingWarning && newReviewRating === 0)}
                      className="px-5 py-2.5 rounded-xl bg-brand-primary text-white font-semibold hover:bg-brand-primary/90 transition-colors disabled:opacity-50"
                    >
                      {isSubmittingReview ? "Posting..." : "Post review"}
                    </button>
                  </div>
                </form>
              ) : null}
            </div>
          )}

          {loadingReviews ? (
            <div className="flex justify-center py-6"><Loader2 className="w-6 h-6 animate-spin text-brand-primary" /></div>
          ) : reviews.length > 0 ? (
            <div className="max-h-96 overflow-y-auto pr-2 space-y-3">
              {reviews.map((review) => {
                const reviewDate = review.createdAt instanceof Timestamp
                  ? review.createdAt.toDate()
                  : review.createdAt instanceof Date
                    ? review.createdAt
                    : null;
                const formattedReviewDate = reviewDate && !Number.isNaN(reviewDate.getTime())
                  ? reviewDate.toLocaleDateString()
                  : "Recently";
                const isOwnReview = user?.uid === review.id;
                const renderDeleteButton = (className: string) => isOwnReview && (
                  <button
                    type="button"
                    onClick={requestDeleteReview}
                    disabled={deletingReview}
                    aria-label="Delete your comment"
                    title="Delete your comment"
                    className={className}
                  >
                    {deletingReview ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  </button>
                );
                return (
                  <article key={review.id} className="glass-panel rounded-2xl p-3">
                    <div className="flex flex-col gap-2 md:flex-row md:items-start md:gap-3">
                      <div className="flex items-center justify-between gap-3 md:block">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="w-10 h-10 rounded-full overflow-hidden bg-brand-primary/10 text-brand-primary flex items-center justify-center font-bold shrink-0">
                            {review.userImage ? (
                              <img src={review.userImage} alt="" className="w-full h-full object-cover" />
                            ) : (
                              (review.userName || "C").charAt(0).toUpperCase()
                            )}
                          </div>
                          <span className="md:hidden truncate font-semibold text-sm">{review.userName || "Customer"}</span>
                        </div>
                        <div className="flex items-center gap-0.5 md:hidden" aria-label={`${review.rating} out of 5 stars`}>
                          {Array.from({ length: 5 }, (_, index) => (
                            <Star key={index} className={`w-3.5 h-3.5 ${index < review.rating ? "text-yellow-500 fill-yellow-500" : "text-foreground/20"}`} />
                          ))}
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="hidden md:flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="font-semibold text-sm">{review.userName || "Customer"}</span>
                          <div className="flex items-center gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
                            {Array.from({ length: 5 }, (_, index) => (
                              <Star key={index} className={`w-3.5 h-3.5 ${index < review.rating ? "text-yellow-500 fill-yellow-500" : "text-foreground/20"}`} />
                            ))}
                          </div>
                          <time className="text-xs text-gray-400">
                            {formattedReviewDate}
                          </time>
                          {renderDeleteButton("ml-auto p-1.5 rounded-md text-red-600 dark:text-red-400 hover:bg-red-500/10 disabled:opacity-50")}
                        </div>
                        <div className="flex items-center justify-end -mt-2 md:hidden">
                          <time className="text-[10px] text-gray-400 -mt-3">{formattedReviewDate}</time>
                        </div>
                        <p className="mt-2 text-sm text-foreground/80 whitespace-pre-wrap break-words">{review.comment}</p>
                        <div className="flex justify-end md:hidden">
                          {renderDeleteButton("mt-1 p-1.5 rounded-md text-red-600 dark:text-red-400 hover:bg-red-500/10 disabled:opacity-50")}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-foreground/60 py-2">No customer reviews yet.</p>
          )}
        </section>
      </div>

      {!isOwnProfile && (
        <ChatButton
          driverId={driverId}
          driverName={driver.username || driver.firstName || "Driver"}
          driverImage={driver.displayImage || ""}
          driverTicketExpiry={driver.ticketExpiry}
          driverVipStars={driver.vipStars}
          autoOpen={autoOpenChat}
          user={user}
          signInWithGoogle={signInWithGoogle}
        />
      )}

      {viewingServicesFor && (
        <PassengerServicesModal
          vehicleId={viewingServicesFor.id}
          vehicleName={viewingServicesFor.name}
          driverId={driverId}
          isOwner={isOwnProfile}
          onEditServices={() => {
            const vehicleId = viewingServicesFor.id;
            setViewingServicesFor(null);
            router.push(`/driver/dashboard?tab=vehicles&editServices=${encodeURIComponent(vehicleId)}`);
          }}
          onClose={() => setViewingServicesFor(null)}
        />
      )}

      {showContactOverlayFor && (
        <HireContactOverlay
          driverId={driverId}
          vehicleName={showContactOverlayFor.name}
          onClose={() => setShowContactOverlayFor(null)}
        />
      )}

      {showReportOverlay && user && (
        <ReportUserOverlay
          reportedUserId={driverId}
          reportedUserRole="driver"
          onClose={() => setShowReportOverlay(false)}
        />
      )}

      {showDeleteConfirmation && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-review-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-5 text-gray-900 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-white">
            <h3 id="delete-review-title" className="text-lg font-bold">Delete comment?</h3>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">Delete your review? You can post a new one afterward.</p>
            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setShowDeleteConfirmation(false)}
                disabled={deletingReview}
                className="w-full rounded-xl border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50 dark:border-slate-600 dark:text-gray-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={removeReview}
                disabled={deletingReview}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deletingReview && <Loader2 className="h-4 w-4 animate-spin" />}
                {deletingReview ? "Deleting..." : "Delete comment"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ImageViewer Overlay */}
      {viewerState.isOpen && (
        <ImageViewerOverlay
          images={viewerState.images}
          initialIndex={viewerState.initialIndex}
          singleMode={viewerState.singleMode}
          onClose={() => setViewerState(prev => ({ ...prev, isOpen: false }))}
        />
      )}
    </div>
  );
}
