import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box,
  Flex,
  Text,
  Group,
  Stack,
  Avatar,
  SimpleGrid,
  Table,
  ActionIcon,
  Select,
} from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";

import {
  FaUser,
  FaBook,
  FaRegAddressCard,
  FaDollarSign,
  FaEye,
  FaClock,
  FaSpinner,
  FaCheckCircle,
} from "react-icons/fa";

import Highcharts from "highcharts";
import HighchartsReactWrapper from "highcharts-react-official";

const HighchartsReact =
  (HighchartsReactWrapper as any)?.default || HighchartsReactWrapper;

import ReaderLayout from "./ReaderLayout";

import {
  getAutographRequests,
  getDashboardOverview,
  getDashboardRevenueAnalytics,
  getDashboardUserGrowth,
  getEbooks,
  getMyProfile,
  getUsers,
  resolveAvatarUrl,
} from "../api";

// "View More" / "View All" / eye icon ke routes: apni route file ke hisaab se theek karein
const ROUTES = {
  requests: "/requests",
  ebooks: "/ebooks",
  readers: "/readers",
  authors: "/author-management",
  requestDetail: (id: string) => `/request-detail/${id}`,
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const unwrap = (res: any) => res?.data ?? res;

function extractArray(res: any): any[] {
  if (Array.isArray(res)) return res;
  if (!res || typeof res !== "object") return [];
  for (const k of [
    "data",
    "items",
    "requests",
    "ebooks",
    "books",
    "users",
    "results",
  ]) {
    const val = res[k];
    if (Array.isArray(val)) return val;
    if (val && typeof val === "object") {
      for (const nk of [
        "items",
        "data",
        "requests",
        "ebooks",
        "books",
        "users",
      ]) {
        if (Array.isArray(val[nk])) return val[nk];
      }
    }
  }
  return [];
}

function toNum(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && !isNaN(Number(v))) {
    return Number(v);
  }
  return null;
}

// Nested object ko "a.b.c" keys mein baraabar karta hai
function flatten(
  obj: any,
  prefix = "",
  depth = 0,
  out: Record<string, any> = {},
) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj) || depth > 3) {
    return out;
  }
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      flatten(v, key, depth + 1, out);
    } else {
      out[key] = v;
    }
  }
  return out;
}

const SKIP_KEYS = /change|growth|percent|trend|rate|diff/i;

function findNumber(
  flat: Record<string, any>,
  patterns: RegExp[],
  skipTrendKeys = true,
): number | null {
  const keys = Object.keys(flat).filter(
    (k) => !skipTrendKeys || !SKIP_KEYS.test(k),
  );
  for (const p of patterns) {
    for (const k of keys) {
      if (p.test(k)) {
        const n = toNum(flat[k]);
        if (n !== null) return n;
      }
    }
  }
  return null;
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function formatLabel(v: unknown): string {
  if (typeof v === "number" && v >= 1 && v <= 12) return MONTHS[v - 1];
  const s = String(v ?? "");
  if (/^\d{4}-\d{2}/.test(s)) {
    const d = new Date(s.length === 7 ? `${s}-01` : s);
    if (!isNaN(d.getTime())) return MONTHS[d.getMonth()];
  }
  if (/^[A-Za-z]{4,}$/.test(s)) return s.slice(0, 3);
  return s;
}

function formatMoney(n: number) {
  if (n >= 1000) return `$${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return `$${n.toLocaleString()}`;
}

type Series = { categories: string[]; reader: number[]; author: number[] };

// Revenue / user-growth ka response -> chart ka data (kai shaklein sambhalta hai)
function toSeries(res: any): Series | null {
  const src = unwrap(res);

  let rows: any[] | null = null;
  if (Array.isArray(src)) {
    rows = src;
  } else if (src && typeof src === "object") {
    for (const k of [
      "items",
      "data",
      "months",
      "monthly",
      "growth",
      "analytics",
      "series",
    ]) {
      if (Array.isArray(src[k])) {
        rows = src[k];
        break;
      }
    }
  }

  if (rows) {
    const categories: string[] = [];
    const reader: number[] = [];
    const author: number[] = [];

    rows.forEach((r) => {
      const flat = flatten(r);
      const label =
        r?.month ?? r?.label ?? r?.name ?? r?.period ?? r?.date ?? "";
      categories.push(formatLabel(label));
      reader.push(findNumber(flat, [/reader/i], false) ?? 0);
      author.push(findNumber(flat, [/author/i], false) ?? 0);
    });

    return { categories, reader, author };
  }

  if (src && typeof src === "object") {
    const keys = Object.keys(src);
    const arrKey = (p: RegExp) =>
      keys.find((k) => p.test(k) && Array.isArray(src[k]));

    const lk = arrKey(/month|label|categor|period/i);
    const rk = arrKey(/reader/i);
    const ak = arrKey(/author/i);

    if (rk || ak) {
      const len = Math.max(
        src[rk ?? ""]?.length ?? 0,
        src[ak ?? ""]?.length ?? 0,
      );
      const categories = lk
        ? (src[lk] as any[]).map(formatLabel)
        : Array.from({ length: len }, (_, i) => String(i + 1));
      const nums = (k?: string) =>
        k ? (src[k] as any[]).map((n) => toNum(n) ?? 0) : Array(len).fill(0);

      return { categories, reader: nums(rk), author: nums(ak) };
    }
  }

  return null;
}

/* ------------------------------------------------------------------ */
/* Chart                                                               */
/* ------------------------------------------------------------------ */

function ChartBox({ options }: { options: Highcharts.Options }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;

    const update = () => setHeight(el.clientHeight);
    update();

    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const merged = useMemo<Highcharts.Options>(
    () => ({
      ...options,
      chart: { ...options.chart, height },
    }),
    [options, height],
  );

  return (
    <div
      ref={wrapRef}
      style={{ position: "relative", flex: 1, minHeight: 150 }}
    >
      <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
        {height > 0 && (
          <HighchartsReact highcharts={Highcharts} options={merged} />
        )}
      </div>
    </div>
  );
}

const kLabel = function (this: any) {
  const v = Number(this.value);
  if (v === 0) return "0";
  return v >= 1000 ? `${v / 1000}k` : String(v);
};

function buildRevenueOptions(s: Series): Highcharts.Options {
  return {
    chart: {
      type: "spline",
      backgroundColor: "transparent",
      spacing: [10, 5, 10, 5],
    },
    title: { text: undefined },
    xAxis: {
      categories: s.categories,
      labels: { style: { color: "#A0A0A0", fontSize: "11px" } },
      lineColor: "rgba(255,255,255,0.1)",
      lineWidth: 1,
      tickColor: "transparent",
    },
    yAxis: {
      min: 0,
      title: {
        text: "Revenue (Dollars)",
        style: { color: "#A0A0A0", fontSize: "10px" },
      },
      labels: {
        formatter: kLabel,
        style: { color: "#A0A0A0", fontSize: "10px" },
      },
      gridLineColor: "rgba(255, 255, 255, 0.08)",
    },
    legend: {
      align: "center",
      verticalAlign: "bottom",
      symbolWidth: 8,
      symbolHeight: 8,
      symbolRadius: 4,
      itemStyle: { color: "#FFE8B6", fontSize: "11px", fontWeight: "400" },
    },
    credits: { enabled: false },
    tooltip: {
      shared: true,
      backgroundColor: "#FFE8B6",
      borderRadius: 6,
      borderWidth: 0,
      style: { color: "#2A1005", fontSize: "10px", fontWeight: "600" },
      formatter: function (this: any) {
        let html = `<b>${this.x}</b>`;
        (this.points ?? []).forEach((p: any) => {
          html += `<br/><span style="color:${p.color}">●</span> ${
            p.series.name
          }: $${Number(p.y).toLocaleString()}`;
        });
        return html;
      },
    },
    plotOptions: {
      spline: { lineWidth: 3, marker: { enabled: false } },
      series: { animation: false },
    },
    series: [
      { type: "spline", name: "Reader", data: s.reader, color: "#C86228" },
      { type: "spline", name: "Author", data: s.author, color: "#FFE8B6" },
    ],
  };
}

function buildGrowthOptions(s: Series): Highcharts.Options {
  const tallest = Math.max(1, ...s.reader.map((r, i) => r + s.author[i]));
  const gap = Math.max(1, Math.round(tallest * 0.1));

  return {
    chart: {
      type: "column",
      backgroundColor: "transparent",
      spacing: [10, 5, 10, 5],
    },
    title: { text: undefined },
    xAxis: {
      categories: s.categories,
      labels: { style: { color: "#A0A0A0", fontSize: "11px" } },
      lineColor: "rgba(255,255,255,0.1)",
      lineWidth: 1,
      tickColor: "transparent",
    },
    yAxis: {
      min: 0,
      allowDecimals: false,
      title: { text: undefined },
      labels: {
        formatter: kLabel,
        style: { color: "#A0A0A0", fontSize: "10px" },
      },
      gridLineColor: "rgba(255, 255, 255, 0.08)",
    },
    legend: { enabled: false },
    credits: { enabled: false },
    tooltip: {
      backgroundColor: "#FFE8B6",
      borderRadius: 6,
      borderWidth: 0,
      style: { color: "#2A1005", fontSize: "10px", fontWeight: "600" },
      formatter: function (this: any) {
        if (this.series.name === "Gap") return false;
        return `<b>${this.x}</b><br/>${this.series.name}: ${Number(
          this.y,
        ).toLocaleString()}`;
      },
    },
    plotOptions: {
      column: {
        stacking: "normal",
        borderWidth: 0,
        borderRadius: 6,
        pointWidth: 7,
        groupPadding: 0.38,
        pointPadding: 0,
      },
      series: { animation: false },
    },
    series: [
      { type: "column", name: "Reader", data: s.reader, color: "#C86228" },
      {
        type: "column",
        name: "Gap",
        data: s.reader.map(() => gap),
        color: "transparent",
        showInLegend: false,
        enableMouseTracking: false,
      },
      { type: "column", name: "Author", data: s.author, color: "#FFE8B6" },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

type RequestRow = {
  id: string;
  shortId: string;
  readerId?: string;
  reader: string;
  readerAvatar: string;
  author: string;
  authorAvatar: string;
  book: string;
  status: "Pending" | "In progress" | "Delivered" | "Rejected";
};

type UserRow = {
  id: string;
  name: string;
  role: string;
  avatar: string;
};

type ScopedEbookRow = {
  id: string;
  title: string;
  subtitle: string;
  avatar: string;
};

function fullName(u: any) {
  if (!u) return "Unknown";
  return `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() || "Unknown";
}

function extractAvatarUrl(obj: any): string {
  if (!obj || typeof obj !== "object") return "";
  return (
    obj.avatarUrl ??
    obj.avatar_url ??
    obj.avatar ??
    obj.profileImage ??
    obj.profile_image ??
    obj.photoUrl ??
    obj.photo ??
    ""
  );
}

function extractCoverUrl(obj: any): string {
  if (!obj || typeof obj !== "object") return "";
  return (
    obj.coverUrl ??
    obj.cover_url ??
    obj.coverImage ??
    obj.cover_image ??
    obj.imageUrl ??
    obj.image_url ??
    obj.thumbnailUrl ??
    obj.thumbnail ??
    extractAvatarUrl(obj)
  );
}

const initialsOf = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";

function UserAvatar({
  url,
  name,
  size = 36,
}: {
  url?: string | null;
  name: string;
  size?: number;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [url]);

  const resolvedSrc = !imgFailed ? resolveAvatarUrl(url) : null;

  return (
    <Avatar
      src={resolvedSrc}
      radius="xl"
      size={size}
      imageProps={{
        onError: () => setImgFailed(true),
      }}
      styles={{
        placeholder: {
          backgroundColor: "#91451F",
          color: "#FFE8B6",
          fontWeight: 700,
          fontSize: Math.round(size * 0.36),
        },
      }}
    >
      {initialsOf(name)}
    </Avatar>
  );
}

function statusLabel(raw: unknown): RequestRow["status"] {
  const s = String(raw ?? "").toUpperCase();
  if (s === "COMPLETED" || s === "DELIVERED" || s === "SIGNED") {
    return "Delivered";
  }
  if (s === "REJECTED") return "Rejected";
  if (s === "IN_PROGRESS" || s === "ACCEPTED") return "In progress";
  return "Pending";
}

function statusStyle(status: RequestRow["status"]) {
  if (status === "Delivered") {
    return {
      bg: "rgba(46, 125, 50, 0.18)",
      color: "#4CAF50",
      border: "1px solid rgba(76, 175, 80, 0.5)",
    };
  }
  if (status === "Rejected") {
    return {
      bg: "rgba(198, 40, 40, 0.18)",
      color: "#EF5350",
      border: "1px solid rgba(239, 83, 80, 0.5)",
    };
  }
  return {
    bg: "rgba(255, 232, 182, 0.12)",
    color: "#FFE8B6",
    border: "1px solid rgba(255, 232, 182, 0.4)",
  };
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function Dashboard() {
  const navigate = useNavigate();
  const isStacked = useMediaQuery("(max-width: 960px)");
  const isMobile = useMediaQuery("(max-width: 600px)");

  const innerContainerBg = "#211E1E";
  const chartBoxBg = "#262323";
  const accentCardBg = "#FFE8B6";
  const titleColor = "#6A4335";
  const numberColor = "#2A1005";

  const [role, setRole] = useState<string>(() =>
    String(localStorage.getItem("role") ?? "").toUpperCase(),
  );

  const [overview, setOverview] = useState<any>(null);
  const [revenue, setRevenue] = useState<Series | null>(null);
  const [growth, setGrowth] = useState<Series | null>(null);
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const [allScopedRequests, setAllScopedRequests] = useState<RequestRow[]>([]);
  const [scopedEbooks, setScopedEbooks] = useState<ScopedEbookRow[]>([]);
  const [scopedEbooksCount, setScopedEbooksCount] = useState<number>(0);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [revenueLoading, setRevenueLoading] = useState(true);
  const [period, setPeriod] = useState<string>("6 Months");

  const isReader = role === "READER";
  const isAuthor = role === "AUTHOR";
  const isScopedRole = isReader || isAuthor;
  const months = period === "12 Months" ? 12 : 6;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      const errs: Record<string, string> = {};
      const msg = (r: PromiseRejectedResult) =>
        r.reason instanceof Error ? r.reason.message : "Something went wrong";

      let detectedRole = String(
        localStorage.getItem("role") ?? "",
      ).toUpperCase();
      let currentUserId = "";

      try {
        const meRes: any = await getMyProfile();
        if (cancelled) return;
        const me = meRes?.user ?? meRes?.data ?? meRes;
        if (me?.role) {
          detectedRole = String(me.role).toUpperCase();
          localStorage.setItem("role", detectedRole);
        }
        if (me?.id) {
          currentUserId = String(me.id);
        }
        setRole(detectedRole);
      } catch {
        // Fallback to localStorage role
      }

      if (cancelled) return;

      if (detectedRole === "READER" || detectedRole === "AUTHOR") {
        const isAuthorFlow = detectedRole === "AUTHOR";
        const [rqRes, ebRes, usRes] = await Promise.allSettled([
          getAutographRequests(1, 50),
          getEbooks(1, 50),
          isAuthorFlow ? Promise.resolve(null) : getUsers(1, 100),
        ]);

        if (cancelled) return;

        const avatarById = new Map<string, string>();
        const avatarByName = new Map<string, string>();

        if (!isAuthorFlow && usRes.status === "fulfilled" && usRes.value) {
          const rawUsers = extractArray(usRes.value);
          rawUsers.forEach((u) => {
            const av = extractAvatarUrl(u);
            if (av) {
              if (u?.id) avatarById.set(String(u.id), av);
              const fn = fullName(u).toLowerCase();
              if (fn !== "unknown") avatarByName.set(fn, av);
            }
          });
        }

        const linkedEbookIds = new Set<string>();

        if (rqRes.status === "fulfilled") {
          const rawList = extractArray(rqRes.value);
          const scoped = currentUserId
            ? rawList.filter((r) => {
                if (isAuthorFlow) {
                  const aid = String(r?.author?.id ?? r?.authorId ?? "");
                  return aid === currentUserId;
                }
                const rid = String(
                  r?.reader?.id ?? r?.readerId ?? r?.userId ?? "",
                );
                return !rid || rid === currentUserId;
              })
            : rawList;

          scoped.forEach((r) => {
            const eid = String(r?.ebook?.id ?? r?.ebookId ?? "");
            if (eid) linkedEbookIds.add(eid);
          });

          const mapped: RequestRow[] = scoped.map((r) => {
            const readerName = fullName(r.reader);
            const readerId = String(r?.reader?.id ?? r?.readerId ?? "");
            const readerAv =
              extractAvatarUrl(r.reader) ||
              (readerId ? avatarById.get(readerId) : "") ||
              avatarByName.get(readerName.toLowerCase()) ||
              "";

            const authorName = fullName(r.author);
            const authorId = String(r?.author?.id ?? r?.authorId ?? "");
            const authorAv =
              extractAvatarUrl(r.author) ||
              (authorId ? avatarById.get(authorId) : "") ||
              avatarByName.get(authorName.toLowerCase()) ||
              "";

            return {
              id: String(r.id),
              shortId: String(r.id).slice(0, 8),
              readerId,
              reader: readerName,
              readerAvatar: readerAv,
              author: authorName,
              authorAvatar: authorAv,
              book: r.ebook?.title ?? r.bookTitle ?? r.title ?? "-",
              status: statusLabel(r.status),
            };
          });

          setAllScopedRequests(mapped);
          setRequests(mapped.slice(0, 4));
        } else {
          errs.requests = msg(rqRes);
        }

        if (ebRes.status === "fulfilled") {
          const rawBooks = extractArray(ebRes.value);
          const scopedBooks = currentUserId
            ? rawBooks.filter((b) => {
                if (isAuthorFlow) {
                  const bookId = String(b?.id ?? "");
                  const aid = String(
                    b?.author?.id ?? b?.authorId ?? b?.assignedAuthorId ?? "",
                  );
                  return (
                    aid === currentUserId ||
                    (bookId && linkedEbookIds.has(bookId))
                  );
                }
                const ownerId = String(
                  b?.reader?.id ??
                    b?.readerId ??
                    b?.user?.id ??
                    b?.userId ??
                    "",
                );
                return !ownerId || ownerId === currentUserId;
              })
            : rawBooks;

          setScopedEbooksCount(scopedBooks.length);
          setScopedEbooks(
            scopedBooks.slice(0, 8).map((b, idx) => ({
              id: String(b.id ?? idx),
              title: b.title ?? b.name ?? "Untitled Ebook",
              subtitle: isAuthorFlow
                ? b.reader
                  ? `Reader: ${fullName(b.reader)}`
                  : b.isSigned
                    ? "Signed"
                    : "Pending Signature"
                : b.author
                  ? `Author: ${fullName(b.author)}`
                  : b.status
                    ? String(b.status)
                    : "My Ebook",
              avatar: extractCoverUrl(b),
            })),
          );
        } else {
          errs.ebooks = msg(ebRes);
        }

        setErrors(errs);
        setLoading(false);
        return;
      }

      // ADMIN (default flow — untouched)
      const [ov, gr, rq, us] = await Promise.allSettled([
        getDashboardOverview(),
        getDashboardUserGrowth(6),
        getAutographRequests(1, 4),
        getUsers(1, 100),
      ]);

      if (cancelled) return;

      if (ov.status === "fulfilled") {
        setOverview(unwrap(ov.value));
      } else errs.overview = msg(ov);

      if (gr.status === "fulfilled") {
        const s = toSeries(gr.value);
        if (s) setGrowth(s);
        else errs.growth = "Unexpected response format";
      } else errs.growth = msg(gr);

      const avatarById = new Map<string, string>();
      let userList: any[] = [];

      if (us.status === "fulfilled") {
        const v: any = us.value;
        const raw = Array.isArray(v)
          ? v
          : (v?.data?.items ?? v?.data ?? v?.items ?? v?.users ?? []);
        userList = Array.isArray(raw) ? raw : [];
        userList.forEach((u) => {
          const av = extractAvatarUrl(u);
          if (u?.id && av) {
            avatarById.set(String(u.id), av);
          }
        });
      }

      if (rq.status === "fulfilled") {
        const list: any[] = Array.isArray(rq.value?.data) ? rq.value.data : [];
        setRequests(
          list.slice(0, 4).map((r) => ({
            id: String(r.id),
            shortId: String(r.id).slice(0, 8),
            reader: fullName(r.reader),
            readerAvatar:
              extractAvatarUrl(r.reader) ||
              avatarById.get(String(r.reader?.id)) ||
              "",
            author: fullName(r.author),
            authorAvatar:
              extractAvatarUrl(r.author) ||
              avatarById.get(String(r.author?.id)) ||
              "",
            book: r.ebook?.title ?? "-",
            status: statusLabel(r.status),
          })),
        );
      } else errs.requests = msg(rq);

      if (us.status === "fulfilled") {
        setUsers(
          userList
            .filter((u) => String(u.role).toUpperCase() !== "ADMIN")
            .slice(0, 12)
            .map((u) => {
              const uRole = String(u.role ?? "");
              return {
                id: String(u.id),
                name: fullName(u),
                role:
                  uRole.charAt(0).toUpperCase() + uRole.slice(1).toLowerCase(),
                avatar: extractAvatarUrl(u),
              };
            }),
        );
      } else errs.users = msg(us);

      setErrors((prev) => ({ ...prev, ...errs }));
      setLoading(false);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  // Revenue chart (Admin only)
  useEffect(() => {
    if (isScopedRole) {
      setRevenueLoading(false);
      return;
    }

    let cancelled = false;
    setRevenueLoading(true);

    async function loadRevenue() {
      try {
        const res = await getDashboardRevenueAnalytics(months);
        if (cancelled) return;

        const s = toSeries(res);
        if (s) {
          setRevenue(s);
          setErrors((prev) => {
            const { revenue: _, ...rest } = prev;
            return rest;
          });
        } else {
          setErrors((prev) => ({
            ...prev,
            revenue: "Unexpected response format",
          }));
        }
      } catch (err) {
        if (cancelled) return;
        setErrors((prev) => ({
          ...prev,
          revenue: err instanceof Error ? err.message : "Something went wrong",
        }));
      } finally {
        if (!cancelled) setRevenueLoading(false);
      }
    }

    loadRevenue();
    return () => {
      cancelled = true;
    };
  }, [months, isScopedRole]);

  const cut = (s: Series | null): Series | null =>
    s
      ? {
          categories: s.categories.slice(-months),
          reader: s.reader.slice(-months),
          author: s.author.slice(-months),
        }
      : null;

  const revenueSeries = useMemo(() => cut(revenue), [revenue, months]);
  const growthSeries = useMemo(() => cut(growth), [growth, months]);

  const revenueOptions = useMemo(
    () => (revenueSeries ? buildRevenueOptions(revenueSeries) : null),
    [revenueSeries],
  );
  const growthOptions = useMemo(
    () => (growthSeries ? buildGrowthOptions(growthSeries) : null),
    [growthSeries],
  );

  // Admin cards ke numbers
  const flat = useMemo(() => flatten(overview), [overview]);
  const fmt = (n: number | null, money = false) =>
    n === null ? "-" : money ? formatMoney(n) : n.toLocaleString();

  const pendingCount = useMemo(
    () => allScopedRequests.filter((r) => r.status === "Pending").length,
    [allScopedRequests],
  );
  const inProgressCount = useMemo(
    () => allScopedRequests.filter((r) => r.status === "In progress").length,
    [allScopedRequests],
  );
  const deliveredCount = useMemo(
    () => allScopedRequests.filter((r) => r.status === "Delivered").length,
    [allScopedRequests],
  );

  const statCards = isAuthor
    ? [
        {
          title: "Linked Ebooks",
          value: scopedEbooksCount.toLocaleString(),
          icon: <FaBook size={16} color={numberColor} />,
          circleIcon: false,
          link: "View More",
          to: ROUTES.ebooks as string | null,
        },
        {
          title: "Pending Requests",
          value: pendingCount.toLocaleString(),
          icon: <FaClock size={16} color={numberColor} />,
          circleIcon: false,
          link: "View More",
          to: ROUTES.requests as string | null,
        },
        {
          title: "In Progress",
          value: inProgressCount.toLocaleString(),
          icon: <FaSpinner size={16} color={numberColor} />,
          circleIcon: false,
          link: "View More",
          to: ROUTES.requests as string | null,
        },
        {
          title: "Signed / Delivered",
          value: deliveredCount.toLocaleString(),
          icon: <FaCheckCircle size={16} color={numberColor} />,
          circleIcon: false,
          link: "View More",
          to: ROUTES.requests as string | null,
        },
      ]
    : isReader
      ? [
          {
            title: "My Ebooks",
            value: scopedEbooksCount.toLocaleString(),
            icon: <FaBook size={16} color={numberColor} />,
            circleIcon: false,
            link: "View More",
            to: ROUTES.ebooks as string | null,
          },
          {
            title: "Pending Requests",
            value: pendingCount.toLocaleString(),
            icon: <FaClock size={16} color={numberColor} />,
            circleIcon: false,
            link: "View More",
            to: ROUTES.requests as string | null,
          },
          {
            title: "In Progress",
            value: inProgressCount.toLocaleString(),
            icon: <FaSpinner size={16} color={numberColor} />,
            circleIcon: false,
            link: "View More",
            to: ROUTES.requests as string | null,
          },
          {
            title: "Delivered",
            value: deliveredCount.toLocaleString(),
            icon: <FaCheckCircle size={16} color={numberColor} />,
            circleIcon: false,
            link: "View More",
            to: ROUTES.requests as string | null,
          },
        ]
      : [
          {
            title: "Total Revenue",
            value: fmt(findNumber(flat, [/total.*revenue/i, /revenue/i]), true),
            icon: <FaDollarSign size={12} color={numberColor} />,
            circleIcon: true,
            link: "This Month",
            to: null as string | null,
          },
          {
            title: "Total Authors",
            value: fmt(findNumber(flat, [/total.*authors?/i, /authors?/i])),
            icon: <FaUser size={16} color={numberColor} />,
            link: "View More",
            to: ROUTES.authors,
          },
          {
            title: "Total Readers",
            value: fmt(findNumber(flat, [/total.*readers?/i, /readers?/i])),
            icon: <FaBook size={16} color={numberColor} />,
            link: "View More",
            to: ROUTES.readers,
          },
          {
            title: "New Requests",
            value: fmt(findNumber(flat, [/new.*requests?/i, /requests?/i])),
            icon: <FaRegAddressCard size={16} color={numberColor} />,
            link: "View More",
            to: ROUTES.requests,
          },
        ];

  const emptyMsg = (text: string) => (
    <Flex align="center" justify="center" style={{ flex: 1, minHeight: 150 }}>
      <Text size="12px" c="#B8B4B0" ta="center">
        {text}
      </Text>
    </Flex>
  );

  const chartBody = (
    options: Highcharts.Options | null,
    error?: string,
    isLoading = loading,
  ) => {
    if (isLoading) return emptyMsg("Loading...");
    if (error) return emptyMsg(error);
    if (!options) return emptyMsg("No data");
    return <ChartBox options={options} />;
  };

  return (
    <ReaderLayout
      title={
        isAuthor
          ? "Author Dashboard"
          : isReader
            ? "Reader Dashboard"
            : "My Dashboard"
      }
      activePage="dashboard"
    >
      <Flex
        direction={isStacked ? "column" : "row"}
        gap={isStacked ? "md" : "xl"}
        align="stretch"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: isStacked ? "auto" : "hidden",
          overflowX: "hidden",
        }}
      >
        <Box
          style={{
            flex: isStacked ? "none" : 1,
            minWidth: 0,
            minHeight: isStacked ? "auto" : 0,
            backgroundColor: innerContainerBg,
            borderRadius: isMobile ? 16 : 24,
            padding: isMobile ? 12 : 20,
            display: "flex",
            flexDirection: "column",
            overflow: isStacked ? "visible" : "hidden",
            boxSizing: "border-box",
          }}
        >
          {errors.overview && !isScopedRole && (
            <Text size="12px" c="#FF6B6B" mb="xs">
              {errors.overview}
            </Text>
          )}

          <SimpleGrid
            cols={{ base: 1, xs: 2, sm: 2, md: 4 }}
            spacing={isMobile ? "xs" : "md"}
            mb="md"
            style={{ flexShrink: 0 }}
          >
            {statCards.map((card) => (
              <Box
                key={card.title}
                p={isMobile ? 10 : "sm"}
                style={{
                  backgroundColor: accentCardBg,
                  borderRadius: 14,
                  minWidth: 0,
                }}
              >
                <Flex justify="space-between" align="flex-start" gap={6}>
                  <Box style={{ minWidth: 0 }}>
                    <Text size="12px" fw={600} c={numberColor} truncate>
                      {card.title}
                    </Text>
                    <Text
                      size={isMobile ? "19px" : "24px"}
                      fw={700}
                      c={numberColor}
                    >
                      {loading ? "..." : card.value}
                    </Text>
                  </Box>

                  {card.circleIcon ? (
                    <Box
                      style={{
                        width: 24,
                        height: 24,
                        flexShrink: 0,
                        borderRadius: "50%",
                        border: `1.5px solid ${numberColor}`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {card.icon}
                    </Box>
                  ) : (
                    <Box style={{ flexShrink: 0 }}>{card.icon}</Box>
                  )}
                </Flex>

                <Flex justify="flex-end" align="center" mt={6}>
                  <Text
                    size="12px"
                    c={titleColor}
                    style={{
                      textDecoration: "underline",
                      cursor: card.to ? "pointer" : "default",
                    }}
                    onClick={() => card.to && navigate(card.to)}
                  >
                    {card.link}
                  </Text>
                </Flex>
              </Box>
            ))}
          </SimpleGrid>

          {/* Charts section: Admin only */}
          {!isScopedRole && (
            <Box
              p={isMobile ? 12 : "md"}
              mb="md"
              style={{
                backgroundColor: chartBoxBg,
                borderRadius: 18,
                flex: isStacked ? "none" : 1,
                minHeight: isStacked ? "auto" : 0,
                display: "flex",
                flexDirection: "column",
              }}
            >
              <SimpleGrid
                cols={{ base: 1, md: 2 }}
                spacing={isMobile ? "md" : "xl"}
                style={{
                  flex: isStacked ? "none" : 1,
                  minHeight: isStacked ? "auto" : 0,
                  gridTemplateRows: isStacked ? "auto" : "minmax(0, 1fr)",
                }}
              >
                <Box
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    minHeight: isStacked ? 180 : 0,
                    minWidth: 0,
                  }}
                >
                  <Flex
                    justify="space-between"
                    align="center"
                    wrap="wrap"
                    gap={8}
                    mb="xs"
                    style={{ minHeight: 30, flexShrink: 0 }}
                  >
                    <Text
                      size={isMobile ? "14px" : "16px"}
                      fw={600}
                      c="#FFE8B6"
                    >
                      Revenue Analytics
                    </Text>

                    <Select
                      data={["6 Months", "12 Months"]}
                      value={period}
                      onChange={(v) => v && setPeriod(v)}
                      allowDeselect={false}
                      w={115}
                      size="xs"
                      styles={{
                        input: {
                          backgroundColor: "transparent",
                          border: "1px solid rgba(255,255,255,0.25)",
                          borderRadius: 20,
                          color: "#FFFFFF",
                          fontSize: "11px",
                        },
                      }}
                    />
                  </Flex>

                  {chartBody(revenueOptions, errors.revenue, revenueLoading)}
                </Box>

                <Box
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    minHeight: isStacked ? 180 : 0,
                    minWidth: 0,
                  }}
                >
                  <Flex
                    align="center"
                    mb="xs"
                    style={{ minHeight: 30, flexShrink: 0 }}
                  >
                    <Text
                      size={isMobile ? "14px" : "16px"}
                      fw={600}
                      c="#FFE8B6"
                    >
                      User Growth
                    </Text>
                  </Flex>

                  {chartBody(growthOptions, errors.growth, loading)}
                </Box>
              </SimpleGrid>
            </Box>
          )}

          {/* Recent Requests Table */}
          <Box
            style={{
              flex: isScopedRole ? 1 : "none",
              minHeight: 0,
              minWidth: 0,
              flexShrink: isScopedRole ? 1 : 0,
              display: "flex",
              flexDirection: "column",
            }}
          >
            <Flex
              justify="space-between"
              align="center"
              mb="xs"
              style={{ flexShrink: 0 }}
            >
              <Text size={isMobile ? "14px" : "16px"} fw={600} c="#FFE8B6">
                {isAuthor
                  ? "Incoming Autograph Requests"
                  : isReader
                    ? "My Recent Requests"
                    : "Recent Requests"}
              </Text>
              <Text
                size="12px"
                c="#FFE8B6"
                style={{ textDecoration: "underline", cursor: "pointer" }}
                onClick={() => navigate(ROUTES.requests)}
              >
                View All
              </Text>
            </Flex>

            <Box
              style={{ width: "100%", overflowX: "auto", overflowY: "auto" }}
            >
              <Table
                verticalSpacing={6}
                horizontalSpacing={isStacked ? "xs" : "sm"}
                withRowBorders
                style={{ minWidth: isStacked ? 440 : 540 }}
                styles={{
                  table: { color: "#FFFFFF" },
                  th: {
                    color: "#FFE8B6",
                    fontSize: isStacked ? "11px" : "12px",
                    fontWeight: 500,
                    borderBottom: "1px solid rgba(255,255,255,0.15)",
                    whiteSpace: "nowrap",
                  },
                  td: {
                    fontSize: isStacked ? "11px" : "12px",
                    borderBottom: "1px solid rgba(255,255,255,0.12)",
                    whiteSpace: "nowrap",
                  },
                }}
              >
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>ID</Table.Th>
                    {!isReader && <Table.Th>Reader</Table.Th>}
                    {!isAuthor && <Table.Th>Author</Table.Th>}
                    <Table.Th>Book Name</Table.Th>
                    <Table.Th>Book Status</Table.Th>
                    <Table.Th>Actions</Table.Th>
                  </Table.Tr>
                </Table.Thead>

                <Table.Tbody>
                  {requests.map((req) => {
                    const st = statusStyle(req.status);

                    return (
                      <Table.Tr key={req.id}>
                        <Table.Td>{req.shortId}</Table.Td>

                        {!isReader && (
                          <Table.Td>
                            <Group gap={6} wrap="nowrap">
                              <UserAvatar
                                url={req.readerAvatar}
                                name={req.reader}
                                size={20}
                              />

                              <Text size={isStacked ? "11px" : "12px"}>
                                {req.reader}
                              </Text>
                            </Group>
                          </Table.Td>
                        )}

                        {!isAuthor && (
                          <Table.Td>
                            <Group gap={6} wrap="nowrap">
                              <UserAvatar
                                url={req.authorAvatar}
                                name={req.author}
                                size={20}
                              />

                              <Text size={isStacked ? "11px" : "12px"}>
                                {req.author}
                              </Text>
                            </Group>
                          </Table.Td>
                        )}

                        <Table.Td fw={500}>{req.book}</Table.Td>

                        <Table.Td>
                          <Box
                            px={8}
                            py={2}
                            style={{
                              display: "inline-block",
                              backgroundColor: st.bg,
                              color: st.color,
                              border: st.border,
                              borderRadius: 20,
                              fontSize: "10px",
                            }}
                          >
                            {req.status}
                          </Box>
                        </Table.Td>

                        <Table.Td>
                          <ActionIcon
                            variant="transparent"
                            color="#FFE8B6"
                            onClick={() =>
                              navigate(ROUTES.requestDetail(req.id))
                            }
                          >
                            <FaEye size={14} />
                          </ActionIcon>
                        </Table.Td>
                      </Table.Tr>
                    );
                  })}
                </Table.Tbody>
              </Table>
            </Box>

            {!loading && requests.length === 0 && (
              <Text ta="center" c="#B8B4B0" size="xs" py="sm">
                {errors.requests ?? "No requests found."}
              </Text>
            )}
          </Box>
        </Box>

        {/* Right Panel: Reader/Author -> Ebooks | Admin -> Users */}
        <Box
          w={isStacked ? "100%" : 230}
          style={{
            flexShrink: 0,
            height: isStacked ? "auto" : "100%",
            maxHeight: isStacked ? 280 : "100%",
            backgroundColor: isScopedRole ? innerContainerBg : "transparent",
            borderRadius: isScopedRole ? (isMobile ? 16 : 24) : 0,
            padding: isScopedRole ? (isMobile ? 12 : 16) : 0,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            boxSizing: "border-box",
          }}
        >
          <Flex
            justify="space-between"
            align="center"
            mb="sm"
            style={{ flexShrink: 0 }}
          >
            <Text size={isMobile ? "17px" : "20px"} fw={600} c="#FFE8B6">
              {isAuthor ? "Linked Ebooks" : isReader ? "My Ebooks" : "Users"}
            </Text>
            {isScopedRole && (
              <Text
                size="11px"
                c="#FFE8B6"
                style={{ textDecoration: "underline", cursor: "pointer" }}
                onClick={() => navigate(ROUTES.ebooks)}
              >
                View All
              </Text>
            )}
          </Flex>

          <Stack
            gap="sm"
            style={{
              flex: 1,
              overflowY: "auto",
              scrollbarWidth: "none",
            }}
          >
            {isScopedRole
              ? scopedEbooks.map((book) => (
                  <Group
                    key={book.id}
                    gap="sm"
                    wrap="nowrap"
                    style={{ cursor: "pointer" }}
                    onClick={() => navigate(ROUTES.ebooks)}
                  >
                    <UserAvatar url={book.avatar} name={book.title} size={36} />

                    <Box style={{ minWidth: 0 }}>
                      <Text
                        size="13px"
                        fw={500}
                        c="#FFE8B6"
                        truncate
                        style={{ lineHeight: 1.2 }}
                      >
                        {book.title}
                      </Text>
                      <Text
                        size="11px"
                        c="#8C8C8C"
                        truncate
                        style={{ lineHeight: 1.2 }}
                      >
                        {book.subtitle}
                      </Text>
                    </Box>
                  </Group>
                ))
              : users.map((user) => (
                  <Group key={user.id} gap="sm" wrap="nowrap">
                    <UserAvatar url={user.avatar} name={user.name} size={36} />

                    <Box style={{ minWidth: 0 }}>
                      <Text
                        size="13px"
                        fw={500}
                        c="#FFE8B6"
                        truncate
                        style={{ lineHeight: 1.2 }}
                      >
                        {user.name}
                      </Text>
                      <Text
                        size="11px"
                        c="#8C8C8C"
                        truncate
                        style={{ lineHeight: 1.2 }}
                      >
                        {user.role}
                      </Text>
                    </Box>
                  </Group>
                ))}

            {!loading && isScopedRole && scopedEbooks.length === 0 && (
              <Text size="xs" c="#8C8C8C">
                {errors.ebooks ?? "No ebooks found."}
              </Text>
            )}

            {!loading && !isScopedRole && users.length === 0 && (
              <Text size="xs" c="#8C8C8C">
                {errors.users ?? "No users found."}
              </Text>
            )}
          </Stack>
        </Box>
      </Flex>
    </ReaderLayout>
  );
}
