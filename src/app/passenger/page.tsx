"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useEffect, useRef } from "react";
import {
  Bike,
  Car,
  Bus,
  Truck,
  Plane,
  Ship,
  Navigation,
  Users,
  Phone,
  ArrowRight,
  ShieldOff,
  Search,
  User,
  Star,
  Info,
  Loader2,
  Gamepad2
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { collection, getDocs, doc, getDoc, query, where, limit, startAfter } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { getVIPBadge, hasValidTicket, hasValidContactTicket } from "@/lib/constants";
import { toast } from "react-hot-toast";
import WordGameModal from "@/components/WordGameModal";

// ── Category images list (swap images here easily) ──
const categoryImages = [
  { name: "Dispatch", image: "/cartoonImages/dispatch-rider.webp" },
  { name: "Keke", image: "/cartoonImages/keke.webp" },
  { name: "Car", image: "/cartoonImages/car.webp" },
  { name: "Mini bus", image: "/cartoonImages/minibus.webp" },
  { name: "Van", image: "/cartoonImages/van.webp" },
  { name: "Bus", image: "/cartoonImages/bus.jpg" },
  { name: "Truck", image: "/cartoonImages/truck.jpg" },
  { name: "Air/Cargo", image: "/cartoonImages/airplane.webp" },
  { name: "Ship", image: "/cartoonImages/ship.jpg" },
];

const categories = [
  { name: "Dispatch", id: "motorbike", icon: Bike, color: "text-orange-500", hoverShadow: "hover:shadow-orange-500/30" },
  { name: "Keke", id: "keke", icon: Navigation, color: "text-green-500", hoverShadow: "hover:shadow-green-500/30" },
  { name: "Car", id: "car", icon: Car, color: "text-blue-500", hoverShadow: "hover:shadow-blue-500/30" },
  { name: "Mini bus", id: "minibus", icon: Bus, color: "text-violet-500", hoverShadow: "hover:shadow-violet-500/30" },
  { name: "Van", id: "van", icon: Truck, color: "text-cyan-500", hoverShadow: "hover:shadow-cyan-500/30" },
  { name: "Bus", id: "bus", icon: Bus, color: "text-indigo-500", hoverShadow: "hover:shadow-indigo-500/30" },
  { name: "Truck", id: "truck", icon: Truck, color: "text-rose-500", hoverShadow: "hover:shadow-rose-500/30" },
  { name: "Air/Cargo", id: "airplane", icon: Plane, color: "text-sky-500", hoverShadow: "hover:shadow-sky-500/30" },
  { name: "Ship", id: "ship", icon: Ship, color: "text-teal-500", hoverShadow: "hover:shadow-teal-500/30" },
];

export default function PassengerCategories() {
  const { user, profile } = useAuth();
  const [showContactsModal, setShowContactsModal] = useState(false);
  const [showHowToBidModal, setShowHowToBidModal] = useState(false);
  const [favoriteDrivers, setFavoriteDrivers] = useState<any[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [showGameModal, setShowGameModal] = useState(false);
  const [categoryCounts, setCategoryCounts] = useState<Record<string, number>>({});

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [lastVisibleDoc, setLastVisibleDoc] = useState<any>(null);
  const [hasMoreSearch, setHasMoreSearch] = useState(false);

  const [favoritesLoaded, setFavoritesLoaded] = useState(false);
  const searchCache = useRef<Record<string, any>>({});

  const [requestDurationDays, setRequestDurationDays] = useState(14);
  const [startTicketCollection, setStartTicketCollection] = useState(true);
  const [ticketCollectionStartedAt, setTicketCollectionStartedAt] = useState<Date | null>(null);

  useEffect(() => {
    const fetchAdminSettings = async () => {
      try {
        const pricingSnap = await getDoc(doc(db, "adminSettings", "pricing"));
        if (pricingSnap.exists()) {
          const data = pricingSnap.data();
          if (data.requestDurationDays !== undefined) {
            setRequestDurationDays(Number(data.requestDurationDays));
          }
          if (data.startTicketCollection !== undefined) {
            setStartTicketCollection(data.startTicketCollection);
          }
          if (data.ticketCollectionStartedAt) {
            if (typeof data.ticketCollectionStartedAt === 'object' && data.ticketCollectionStartedAt._seconds) {
              setTicketCollectionStartedAt(new Date(data.ticketCollectionStartedAt._seconds * 1000));
            } else if (typeof data.ticketCollectionStartedAt === 'object' && typeof data.ticketCollectionStartedAt.toDate === 'function') {
              setTicketCollectionStartedAt(data.ticketCollectionStartedAt.toDate());
            } else {
              setTicketCollectionStartedAt(new Date(data.ticketCollectionStartedAt));
            }
          }
        }
      } catch (err) {
        console.error("Error fetching admin settings:", err);
      }
    };
    fetchAdminSettings();

    // Fetch vehicle counts per category
    const fetchCounts = async () => {
      try {
        const res = await fetch("/api/vehicles/counts");
        const json = await res.json();
        if (json.success) {
          setCategoryCounts(json.counts);
        }
      } catch (err) {
        console.error("Error fetching vehicle counts:", err);
      }
    };
    fetchCounts();
  }, []);

  useEffect(() => {
    const fetchFavorites = async () => {
      if (!user) return;
      if (favoritesLoaded) return;
      try {
        setLoadingContacts(true);
        const favSnap = await getDocs(collection(db, "users", user.uid, "favorites"));
        const driverPromises = favSnap.docs.map(async (d) => {
          const driverDoc = await getDoc(doc(db, "users", d.id));
          if (driverDoc.exists()) {
            return { id: d.id, ...driverDoc.data() };
          }
          return null;
        });

        const drivers = (await Promise.all(driverPromises)).filter(Boolean);
        setFavoriteDrivers(drivers);
        setFavoritesLoaded(true);
      } catch (err) {
        console.error("Error fetching favorites:", err);
      } finally {
        setLoadingContacts(false);
      }
    };

    if (showContactsModal) {
      fetchFavorites();
    }
  }, [user, showContactsModal, favoritesLoaded]);

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setLastVisibleDoc(null);
      setHasMoreSearch(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchSearchResults(false, controller.signal);
    }, 500);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);


  const fetchSearchResults = async (loadMore = false, signal?: AbortSignal) => {
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    try {
      const qLower = searchQuery.toLowerCase();

      // Calculate offset based on current results if loading more
      const currentOffset = loadMore ? searchResults.length : 0;
      const cacheKey = `${qLower}_${currentOffset}`;

      if (searchCache.current[cacheKey]) {
        if (loadMore) {
          setSearchResults(prev => [...prev, ...searchCache.current[cacheKey].data]);
        } else {
          setSearchResults(searchCache.current[cacheKey].data);
        }
        setHasMoreSearch(searchCache.current[cacheKey].hasMore);
        setIsSearching(false);
        return;
      }

      const res = await fetch(`/api/drivers/search?q=${encodeURIComponent(qLower)}&offset=${currentOffset}&limit=40`, { signal });

      let json;
      try {
        json = await res.json();
      } catch (e) {
        if (signal?.aborted) return;
        throw new Error("Invalid response from server");
      }

      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to search drivers");
      }

      const results = json.drivers || json.data || [];

      if (loadMore) {
        setSearchResults(prev => [...prev, ...results]);
      } else {
        setSearchResults(results);
      }

      setHasMoreSearch(json.hasMore);

      searchCache.current[cacheKey] = {
        data: results,
        hasMore: json.hasMore
      };

    } catch (error: any) {
      if (error?.name !== "AbortError") {
        console.error("Error searching drivers:", error);
        toast.error(error.message || "Failed to search drivers. Check configuration.");
      }
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <div className="min-h-screen pt-5 pb-12 md:py-16 px-3 md:px-6 relative overflow-hidden">
      {/* Background decorations */}
      <div className="absolute top-0 right-0 w-[40rem] h-[40rem] bg-brand-secondary/10 rounded-full blur-3xl -z-10 animate-pulse-slow pointer-events-none"></div>

      <div className="max-w-6xl mx-auto z-10 relative">
        <div className="text-center md:text-center mb-6 md:mb-8 relative flex flex-col items-center">
          <div className="flex flex-row justify-between items-center w-full mb-4 md:mb-6 px-2 md:px-0 md:justify-center">
            <h1 className="text-xl md:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-brand-secondary to-brand-primary text-left md:text-center">
              Choose Your Ride
            </h1>

            <button
              onClick={() => setShowContactsModal(true)}
              className="md:absolute md:right-0 md:top-2 flex items-center gap-1.5 md:gap-2 px-3 py-1.5 md:px-4 md:py-2 bg-brand-primary text-white rounded-xl font-medium text-xs md:text-sm hover:bg-brand-primary/90 transition-all shadow-lg hover:shadow-brand-primary/30 hover:-translate-y-0.5 border border-brand-primary/50"
            >
              <Users className="w-3.5 h-3.5 md:w-4 md:h-4" />
              <span>My Contacts</span>
            </button>
          </div>

          <div className="w-full max-w-2xl px-4 mx-auto mb-4">
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <Search className="h-5 w-5 text-foreground/50" />
              </div>
              <input
                type="text"
                placeholder="Search for drivers, names, or locations..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="text-sm md:text-base w-full pl-10 md:pl-12 pr-4 py-1.5 md:py-2 bg-white dark:bg-slate-900 border border-gray-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary transition-all shadow-lg placeholder:text-slate-400 dark:placeholder:text-slate-500 text-base rounded-2xl md:rounded-xl"
              />
              {isSearching && (
                <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
                  <Loader2 className="h-5 w-5 text-brand-primary animate-spin" />
                </div>
              )}
            </div>
          </div>
        </div>

        {searchQuery.trim() ? (
          // Search Results View
          <div className="px-1 md:px-0">
            {searchResults.length > 0 ? (
              <div className="mb-6">
                <h2 className="text-xl md:text-2xl font-bold mb-6 flex items-center gap-2">
                  <User className="text-brand-primary" /> Driver Profiles Found
                </h2>
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 md:gap-6 w-full">
                  {searchResults.map((driver, index) => (
                    <Link href={`/driver/profile/${driver.id}`} key={`${driver.id}-${index}`} className="block">
                      <div className="glass-panel p-3 md:p-6 rounded-md md:rounded-2xl flex flex-col md:flex-row items-center md:items-start text-center md:text-left gap-2 md:gap-4 hover:shadow-lg transition-all border border-brand-primary/20 hover:border-brand-primary/50 cursor-pointer h-full">
                        <div className="relative w-12 h-12 md:w-16 md:h-16 flex-shrink-0">
                          {getVIPBadge(driver.vipStars) && (
                            <div className={`absolute -top-1 -right-1 z-10 px-1 py-0.5 rounded-full text-[8px] font-bold uppercase tracking-wider shadow-lg ${getVIPBadge(driver.vipStars)?.colorClass}`}>
                              {getVIPBadge(driver.vipStars)?.tag}
                            </div>
                          )}
                          <div className="w-full h-full rounded-full overflow-hidden bg-card-border">
                            {driver.displayImage ? (
                              <img src={driver.displayImage} alt={driver.username} className="w-full h-full object-cover" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-brand-primary/10 text-brand-primary font-bold text-lg md:text-xl uppercase">
                                {driver.username?.charAt(0) || driver.firstName?.charAt(0) || "D"}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex-1 min-w-0 w-full flex flex-col items-center md:items-start">
                          <h3 className="font-bold text-sm md:text-lg w-full truncate flex flex-col md:flex-row items-center justify-center md:justify-start gap-1 md:gap-2">
                            <span className="truncate">{driver.username || driver.firstName}</span>
                            {driver.vipStars >= 1 && driver.vipStars < 5 && (
                              <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                            )}
                            {driver.vipStars === 5 && (
                              <span className="flex items-center justify-center gap-1 text-[8px] md:text-[10px] font-black text-amber-500 bg-gradient-to-br from-slate-900 to-black px-2 py-0.5 rounded-full border border-slate-700 shadow-md">
                                ULTIMATE VIP <Star className="w-2 h-2 md:w-3 md:h-3 fill-amber-500" />
                              </span>
                            )}
                          </h3>
                          <p className="text-[10px] md:text-sm text-foreground/60 w-full truncate mt-0.5">{driver.operatingCity || "No city set"}</p>

                          <div className="flex items-center justify-center md:justify-start gap-0.5 mt-1.5 mb-1 w-full" aria-label={`${(driver.driverRating || 0).toFixed(1)} out of 5 customer rating`}>
                            {[1, 2, 3, 4, 5].map((star) => (
                              <Star
                                key={star}
                                className={`w-2 h-2 md:w-3 md:h-3 ${star <= Math.round(driver.driverRating || 0) ? "text-yellow-500 fill-yellow-500" : "text-gray-300 dark:text-gray-600"}`}
                              />
                            ))}
                            <span className="text-[9px] md:text-[10px] font-medium text-gray-500 dark:text-gray-400 ml-1">
                              {driver.driverReviewCount ? `${driver.driverRating.toFixed(1)} (${driver.driverReviewCount})` : "No reviews"}
                            </span>
                          </div>

                          <div className="mt-1 text-xs font-semibold text-brand-primary inline-block">
                            View Profile →
                          </div>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
                {hasMoreSearch && (
                  <div className="flex justify-center mt-8">
                    <button
                      onClick={() => fetchSearchResults(true)}
                      className="px-6 py-3 bg-card-border/50 text-foreground font-bold rounded-xl hover:bg-card-border transition-colors border border-card-border flex items-center gap-2"
                    >
                      {isSearching ? <Loader2 className="w-5 h-5 animate-spin" /> : "Load More"}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              !isSearching && (
                <div className="text-center py-20 bg-foreground/5 rounded-3xl border border-card-border border-dashed mt-8">
                  <User className="w-16 h-16 text-foreground/20 mx-auto mb-4" />
                  <h3 className="text-xl font-bold mb-2">No Drivers Found</h3>
                  <p className="text-foreground/60 max-w-md mx-auto">
                    We couldn't find any drivers matching "{searchQuery}". Try a different name or location.
                  </p>
                </div>
              )
            )}
          </div>
        ) : (
          // Categories View (Default)
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 md:gap-6">
            {categories.map((cat) => {
              const Icon = cat.icon;
              const catImage = categoryImages.find((ci) => ci.name === cat.name)?.image || "/categories/car.png";
              return (
                <Link key={cat.id} href={`/passenger/${cat.id}`} className="group block">
                  <div
                    className={`rounded-xl flex flex-col transition-all duration-300 hover:scale-[1.03] hover:shadow-xl ${cat.hoverShadow} relative overflow-hidden border-2 border-gray-400 dark:border-blue-400/50 shadow-lg`}
                  >
                    <div className="relative aspect-square w-full shrink-0 overflow-hidden">
                      <Image
                        src={catImage}
                        alt={cat.name}
                        fill
                        sizes="(max-width: 768px) 50vw, 33vw"
                        className="object-cover object-center"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/25 to-transparent" />
                    </div>

                    <div className="w-full shrink-0 dark:bg-black/70 bg-white/85 px-3 py-2 md:px-4 md:py-2.5 flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Icon className={`w-3.5 h-3.5 md:w-4 md:h-4 ${cat.color}`} />
                        <h3 className="font-bold text-sm md:text-base dark:text-white text-gray-900">{cat.name}</h3>
                      </div>
                      <span className="text-[10px] md:text-xs font-medium dark:text-gray-300 text-gray-600">
                        vch: {categoryCounts[cat.id] ?? 0}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}

            {/* Games Card */}
            <div onClick={() => setShowGameModal(true)} className="group block cursor-pointer">
              <div className={`glass-panel rounded-lg md:rounded-2xl p-4 md:p-8 flex h-full min-h-[140px] md:min-h-[220px] flex-col items-center justify-center text-center transition-all duration-300 hover:-translate-y-2 hover:shadow-xl hover:shadow-fuchsia-500/20 border-2 border-transparent hover:border-fuchsia-500/50`}>
                <div className={`w-12 h-12 md:w-16 md:h-16 rounded-full bg-fuchsia-500/10 flex items-center justify-center mb-2 group-hover:scale-110 group-hover:bg-fuchsia-500/20 transition-all duration-300`}>
                  <Gamepad2 className={`w-6 h-6 md:w-8 md:h-8 text-fuchsia-500`} />
                </div>
                <h3 className="font-bold text-sm md:text-lg mb-1">Games</h3>
                <p className="text-[10px] md:text-xs text-foreground/60 mb-2">Are you bored? Have some fun!</p>
                <div className="bg-fuchsia-500 text-white text-[10px] md:text-xs font-bold px-3 py-1 md:px-4 md:py-1.5 rounded-full shadow-md group-hover:bg-fuchsia-600 transition-colors">Play Now!</div>
              </div>
            </div>
          </div>
        )}
      </div>

      {showContactsModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-3 animate-in fade-in duration-200">
          <div className="bg-background dark:bg-[#0f172a] bg-[#f8fafc] border border-card-border rounded-3xl p-4 md:p-6 max-w-sm w-full text-center shadow-2xl relative zoom-in-95 duration-200">
            <button
              onClick={() => setShowContactsModal(false)}
              className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full bg-card-border/50 text-foreground/50 hover:bg-card-border hover:text-foreground transition-all"
            >
              ✕
            </button>
            <div className="w-16 h-16 bg-card-border/50 rounded-full flex items-center justify-center mx-auto mb-4 border border-card-border">
              <Users className="w-8 h-8 text-foreground/50" />
            </div>
            <h2 className="text-xl font-bold mb-4">My Contacts</h2>

            <div className="max-h-[60vh] overflow-y-auto px-2 mb-6 space-y-3">
              {loadingContacts ? (
                <div className="flex flex-col items-center justify-center py-8 text-foreground/50">
                  <Loader2 className="w-8 h-8 animate-spin mb-2" />
                  <p className="text-sm">Loading contacts...</p>
                </div>
              ) : favoriteDrivers.length === 0 ? (
                <p className="text-foreground/70 py-8 text-sm">
                  No contacts found. You haven't added any favorite drivers yet.
                </p>
              ) : (
                favoriteDrivers.map(driver => {
                  const hasContactAccess = hasValidContactTicket(driver.ticketExpiry, startTicketCollection, driver.driverCreatedAt || driver.createdAt, ticketCollectionStartedAt);

                  return (
                    <div key={driver.id} className="flex items-center gap-3 p-3 glass-panel rounded-xl border border-card-border hover:border-brand-primary/30 transition-all text-left">
                      <div className="w-12 h-12 rounded-full bg-card-border overflow-hidden flex-shrink-0">
                        {driver.displayImage ? (
                          <img src={driver.displayImage} alt={driver.username} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-brand-primary/10 text-brand-primary font-bold text-lg uppercase">
                            {driver.username?.charAt(0) || driver.firstName?.charAt(0) || "D"}
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-sm truncate flex items-center gap-1">
                          <span className="truncate">{driver.username || driver.firstName}</span>
                          {driver.vipStars >= 1 && driver.vipStars < 5 && (
                            <Star className="w-3 h-3 text-amber-500 fill-amber-500 flex-shrink-0" />
                          )}
                          {driver.vipStars === 5 && (
                            <span className="flex items-center justify-center gap-1 text-[8px] font-black text-amber-500 bg-gradient-to-br from-slate-900 to-black px-1.5 py-0.5 rounded-full border border-slate-700 shadow-md flex-shrink-0">
                              VIP <Star className="w-2 h-2 fill-amber-500" />
                            </span>
                          )}
                        </h4>
                        {hasContactAccess && driver.phone ? (
                          <div className="flex flex-col mt-0.5 gap-1">
                            <p className="text-xs text-foreground/60 flex items-center gap-1">
                              <Phone className="w-3 h-3 text-brand-primary" /> {driver.phone}
                            </p>
                            <div className="flex items-center gap-0.5">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <Star
                                  key={star}
                                  className={`w-2.5 h-2.5 ${star <= Math.min(5, Math.floor((driver.jobsWon || 0) / 2)) ? "text-yellow-500 fill-yellow-500" : "text-gray-300 dark:text-gray-600 fill-gray-300 dark:fill-gray-600"}`}
                                />
                              ))}
                              <span className="text-[9px] font-medium text-gray-500 dark:text-gray-400 ml-1">
                                Level {Math.min(5, Math.floor((driver.jobsWon || 0) / 2))}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <p className="text-[10px] text-rose-500/80 flex items-center gap-1 mt-0.5">
                            <ShieldOff className="w-3 h-3" /> Contact hidden
                          </p>
                        )}
                      </div>

                      <Link
                        href={`/driver/profile/${driver.id}`}
                        className="p-2 bg-brand-primary/10 text-brand-primary hover:bg-brand-primary hover:text-white rounded-lg transition-colors flex-shrink-0"
                      >
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                    </div>
                  );
                })
              )}
            </div>
            <button
              onClick={() => setShowContactsModal(false)}
              className="w-full py-3 bg-brand-primary text-white rounded-xl font-semibold hover:bg-brand-primary/90 transition-colors shadow-lg shadow-brand-primary/20"
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* How To Bid Modal */}
      {showHowToBidModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-background dark:bg-[#0f172a] bg-[#f8fafc] border border-card-border rounded-xl md:rounded-3xl p-4 md:p-8 max-w-2xl w-full shadow-2xl relative zoom-in-95 duration-200 max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setShowHowToBidModal(false)}
              className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full bg-card-border/50 text-foreground/50 hover:bg-card-border hover:text-foreground transition-all"
            >
              ✕
            </button>
            <div className="w-16 h-16 bg-brand-primary/10 rounded-full flex items-center justify-center mx-auto mb-4 border border-brand-primary/20">
              <Info className="w-8 h-8 text-brand-primary" />
            </div>

            <h2 className="text-2xl font-bold mb-6 text-center">How Bidding Works</h2>
            <div className="space-y-6 text-sm text-foreground/80 text-left">
              <div className="bg-foreground/5 p-4 rounded-xl">
                <h3 className="font-bold text-foreground mb-2">For Passengers: Creating Job Requests</h3>
                <p>When you need a ride or service, you can post a job request for drivers to bid on. Use the <strong>"Create Bid"</strong> button directly on any vehicle category page to post your request.</p>
                <ul className="list-disc pl-5 space-y-1 mt-2">
                  <li>Your VIP tier determines how many requests you can create (Non-VIP users get <strong>1 free request</strong> per month). Limits reset monthly.</li>
                  <li>Requests remain active for <strong>{requestDurationDays} {requestDurationDays === 1 ? 'day' : 'days'}</strong> before automatically expiring.</li>
                  <li>If you delete your own bid, or if it expires without a driver being chosen, the bid limit is <strong>not</strong> returned to you.</li>
                </ul>
              </div>

              <div className="bg-foreground/5 p-4 rounded-xl">
                <h3 className="font-bold text-foreground mb-2">For Drivers: Bidding on Jobs</h3>
                <p>Find jobs by clicking <strong>"Bid for Job"</strong> on your driver dashboard, or by using the <strong>"Bid for jobs"</strong> button directly on any vehicle category page.</p>
                <ul className="list-disc pl-5 space-y-1 mt-2">
                  <li>Placing a bid consumes one of your available bids. (Non-VIP drivers receive <strong>1 free bid</strong> per month). Higher VIP levels grant more bids.</li>
                  <li>Bids reset completely at the start of each month (they do not roll over).</li>
                  <li>If a passenger deletes a job request you bid on, your bid count <strong>is returned</strong> to you.</li>
                </ul>
              </div>

              <div className="bg-foreground/5 p-4 rounded-xl">
                <h3 className="font-bold text-foreground mb-2">Disappointments & Reporting</h3>
                <p>If a passenger or driver cancels maliciously or disappoints:</p>
                <ul className="list-disc pl-5 space-y-1 mt-2">
                  <li>Your consumed bid or request limit is <strong>not automatically returned</strong>.</li>
                  <li>You should <strong>report the user</strong> directly from their <strong>profile page</strong> or within the <strong>chat UI</strong> so the platform can take action.</li>
                </ul>
              </div>
            </div>

            <button
              onClick={() => setShowHowToBidModal(false)}
              className="w-full mt-8 py-3 bg-brand-primary text-white rounded-xl font-bold hover:bg-brand-primary/90 transition-colors shadow-lg shadow-brand-primary/20"
            >
              I Understand
            </button>
          </div>
        </div>
      )}

      {showGameModal && (
        <WordGameModal onClose={() => setShowGameModal(false)} />
      )}
    </div>
  );
}
