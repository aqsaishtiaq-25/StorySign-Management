import { useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import {
  Box,
  Button,
  Flex,
  Loader,
  Menu,
  Modal,
  Stack,
  Table,
  Text,
  TextInput,
  UnstyledButton,
} from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { FaSearch, FaFilter, FaEdit } from "react-icons/fa";
import { MdOutlineVerified } from "react-icons/md";

import ReaderLayout from "./ReaderLayout";
import Pagination from "./Pagination"; // path apne folder ke hisaab se theek kar lein
import {
  getAutographFeeHistory,
  getCurrentAutographFee,
  updateAutographFee,
} from "../api";

/**
- SIZING
- One "u" = 1 Figma pixel, scaled so the frame fits the screen height.
- Sidebar, header, logo, search and profile come from ReaderLayout.
 */
const u = (n: number): string => `calc(var(--u) * ${n})`;
const uMin = (n: number, min: number): string =>
  `max(${min}px, calc(var(--u) * ${n}))`;

const rootVars = { "--u": "calc(100dvh / 1024)" } as CSSProperties;

/** ek page par kitni rows dikhani hain */
const PAGE_SIZE = 4;

type FeeHistoryFilter = "ALL" | "WEEK" | "MONTH" | "DAYS_30";

const FEE_FILTER_ITEMS: { value: FeeHistoryFilter; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "WEEK", label: "This Week" },
  { value: "MONTH", label: "This Month" },
  { value: "DAYS_30", label: "Last 30 Days" },
];

/** Icon wrapper: fixed crisp icon size so it never distorts on narrow screens */
const Ico = ({
  icon: Icon,
  n,
  min,
  color,
}: {
  icon: any;
  n: number;
  min: number;
  color?: string;
}) => (
  <Box
    style={{
      minWidth: min,
      minHeight: min,
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
      color,
    }}
  >
    <Icon size={min} />
  </Box>
);

const C = {
  bg: "#303030",
  panel: "#211F1F",
  cream: "#FFE8B6",
  brown: "#8C451F",
  active: "#91451F",
  border: "#45413D",
  white: "#F7E5D7",
  muted: "#C9C3B6",
};

type HistoryRow = {
  id: string;
  fee: string;
  updatedBy: string;
  date: string;
  rawDate: string | null;
};

function formatDate(value: unknown) {
  if (!value) return "-";
  const d = new Date(String(value));
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function matchesFeeFilter(
  rawDate: string | null,
  filter: FeeHistoryFilter,
): boolean {
  if (filter === "ALL") return true;
  if (!rawDate) return false;

  const d = new Date(rawDate);
  if (isNaN(d.getTime())) return false;

  const now = new Date();
  if (filter === "MONTH") {
    return (
      d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()
    );
  }

  const diffMs = now.getTime() - d.getTime();
  const diffDays = diffMs / (1000 * 60 * 60 * 24);
  if (filter === "WEEK") return diffDays >= -1 && diffDays <= 7;
  if (filter === "DAYS_30") return diffDays >= -1 && diffDays <= 30;
  return true;
}

// History ka ek item -> table ki row
function toHistoryRow(h: any, index: number): HistoryRow {
  // Fee: pehle jaane-pehchane names, phir koi bhi key jis ke naam mein fee/amount/price/value ho
  let amount =
    h.amount ??
    h.fee ??
    h.newAmount ??
    h.newFee ??
    h.autographFee ??
    h.price ??
    h.value;

  if (amount === undefined || amount === null) {
    const key = Object.keys(h).find(
      (k) => /fee|amount|price|value/i.test(k) && typeof h[k] !== "object",
    );
    if (key) amount = h[key];
  }

  // Updated By: backend text bheje to wahi dikhao, warna naam se banao
  const by = h.updatedBy ?? h.admin ?? h.user;
  let updatedBy = "Fee has been updated by Admin";

  if (typeof by === "string" && by.trim()) {
    updatedBy = by.trim().replace(/\bAdmin\s+Admin\b/i, "Admin");
  } else if (by && typeof by === "object") {
    const name = `${by.firstName ?? ""} ${by.lastName ?? ""}`.trim();
    if (name && name.toLowerCase() !== "admin") {
      updatedBy = `Fee has been updated by Admin (${name})`;
    }
  }

  const rawDateVal = h.createdAt ?? h.updatedAt ?? h.date ?? null;

  return {
    id: String(h.id ?? index),
    fee: amount !== undefined && amount !== null ? `$${amount}/m` : "-",
    updatedBy,
    date: formatDate(rawDateVal),
    rawDate: rawDateVal ? String(rawDateVal) : null,
  };
}

function validateAutographFee(rawValue: string): string {
  const cleaned = rawValue.replace(/^\$/, "").trim();

  if (!cleaned) {
    return "Please enter an autograph fee.";
  }

  if (/[^0-9.]/.test(cleaned)) {
    return "Please enter numbers only (e.g., 12 or 5.80).";
  }

  if (
    (cleaned.match(/\./g) || []).length > 1 ||
    cleaned.startsWith(".") ||
    cleaned.endsWith(".")
  ) {
    return "Please enter a valid amount (e.g., 12 or 5.80).";
  }

  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return "Maximum 2 decimal places are allowed (e.g., 1.23 or 5.80).";
  }

  const num = Number(cleaned);
  if (num < 1) {
    return "Autograph fee must be at least $1.";
  }

  if (num > 100 || (num === 100 && cleaned.includes("."))) {
    return "Autograph fee cannot exceed $100 (enter 100 without decimals).";
  }

  return "";
}

export default function Autograph() {
  const isCompact = useMediaQuery("(max-width: 900px)");
  const isMobile = useMediaQuery("(max-width: 600px)");
  const isTiny = useMediaQuery("(max-width: 420px)");

  // "list" = screen 1, "edit" = screen 2, success popup = screen 3
  const [view, setView] = useState<"list" | "edit">("list");
  const [successOpen, setSuccessOpen] = useState<boolean>(false);

  const [currentFee, setCurrentFee] = useState<string>("-");
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [serverPages, setServerPages] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");

  const [reloadKey, setReloadKey] = useState<number>(0);
  const [tableSearch, setTableSearch] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [historyFilter, setHistoryFilter] = useState<FeeHistoryFilter>("ALL");
  const [activePage, setActivePage] = useState<number>(1);
  const [fee, setFee] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string>("");

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(tableSearch);
      setActivePage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [tableSearch]);

  // Current fee: shuru mein aur har update ke baad
  useEffect(() => {
    getCurrentAutographFee()
      .then((res: any) => {
        const amount = res?.amount ?? res?.data?.amount;
        setCurrentFee(amount !== undefined ? `$${amount}` : "-");
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Could not load fee"),
      );
  }, [reloadKey]);

  // History: page, debouncedSearch, historyFilter aur reloadKey ke mutabiq
  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError("");

        const hasSearch = Boolean(debouncedSearch.trim());
        const hasFilter = historyFilter !== "ALL";
        const fetchPage = hasSearch || hasFilter ? 1 : activePage;
        const fetchLimit = hasSearch || hasFilter ? 100 : PAGE_SIZE;

        const res: any = await getAutographFeeHistory({
          page: fetchPage,
          limit: fetchLimit,
          ...(hasSearch ? { search: debouncedSearch.trim() } : {}),
          ...(hasFilter ? { filter: historyFilter } : {}),
        });
        const list: any[] = Array.isArray(res)
          ? res
          : (res.data ?? res.items ?? res.history ?? []);

        if (!cancelled) {
          setRows(list.map(toHistoryRow));
          if (hasSearch || hasFilter) {
            setServerPages(null);
          } else {
            setServerPages(
              res?.pagination?.totalPages ?? res?.meta?.totalPages ?? null,
            );
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Something went wrong");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [activePage, debouncedSearch, historyFilter, reloadKey]);

  const filteredHistory = useMemo(() => {
    const query = debouncedSearch.trim().toLowerCase();

    return rows.filter((row) => {
      const matchesQuery =
        !query ||
        `${row.fee} ${row.updatedBy} ${row.date}`.toLowerCase().includes(query);
      return matchesQuery && matchesFeeFilter(row.rawDate, historyFilter);
    });
  }, [debouncedSearch, historyFilter, rows]);

  // ---------- Pagination ----------
  const totalPages =
    serverPages ?? Math.max(1, Math.ceil(filteredHistory.length / PAGE_SIZE));
  const currentPage = serverPages
    ? activePage
    : Math.min(activePage, totalPages);
  const start = (currentPage - 1) * PAGE_SIZE;
  const visibleHistory = serverPages
    ? filteredHistory
    : filteredHistory.slice(start, start + PAGE_SIZE);
  // --------------------------------

  const cleanFee = fee.replace(/^\$/, "").trim();

  const handleSelectFilter = (next: FeeHistoryFilter) => {
    setHistoryFilter(next);
    setActivePage(1);
  };

  const activeFilterLabel =
    FEE_FILTER_ITEMS.find((item) => item.value === historyFilter)?.label ??
    "Filter";

  const openEdit = () => {
    setFee("");
    setSaveError("");
    setView("edit");
  };

  const handleFeeChange = (val: string) => {
    setFee(val);
    const cleaned = val.replace(/^\$/, "").trim();
    if (/[^0-9.]/.test(cleaned)) {
      setSaveError("Please enter numbers only (e.g., 12 or 5.80).");
    } else if (saveError) {
      setSaveError(validateAutographFee(val));
    }
  };

  const handleUpdate = async () => {
    if (saving) return;

    const validationError = validateAutographFee(fee);
    if (validationError) {
      setSaveError(validationError);
      return;
    }

    try {
      setSaving(true);
      setSaveError("");
      await updateAutographFee(Number(cleanFee));
      setSuccessOpen(true);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Could not update autograph fee",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleOkay = () => {
    // naya fee aur history dobara mangwayenge, aur list par wapas
    setSuccessOpen(false);
    setView("list");
    setActivePage(1);
    setReloadKey((k) => k + 1);
  };

  return (
    <ReaderLayout
      title={view === "list" ? "Autograph Fee Management" : "Autograph Fee"}
      activePage="autograph"
    >
      <style>{`
        @import url("https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800&display=swap");
        :root { --u: calc(100dvh / 1024); }
        .hide-scrollbar {
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        .hide-scrollbar::-webkit-scrollbar { display: none; }
        .action:hover { opacity: .85; }
      `}</style>

      <Box
        style={{
          ...rootVars,
          flex: 1,
          minHeight: 0,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          fontFamily: '"Nunito", Arial, sans-serif',
        }}
      >
        {/* ================= SCREEN 1: LIST ================= */}
        {view === "list" && (
          <>
            <Box
              bg={C.panel}
              style={{
                flex: 1,
                minHeight: 0,
                minWidth: 0,
                padding: isMobile
                  ? "14px 12px 0"
                  : isCompact
                    ? "22px 20px 0"
                    : `${u(38)} ${u(30)} 0`,
                borderRadius: isMobile ? "16px" : u(18),
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
              }}
            >
              <Text
                c={C.cream}
                fw={600}
                style={{
                  fontSize: isMobile ? "17px" : uMin(34, 17),
                  lineHeight: 1.2,
                }}
              >
                Current Autograph Fee
              </Text>

              {/* CURRENT FEE CARD */}
              <Flex
                bg={C.cream}
                align="center"
                justify="space-between"
                wrap="wrap"
                gap={8}
                style={{
                  flexShrink: 0,
                  minHeight: isMobile ? 58 : uMin(84, 68),
                  marginTop: isMobile ? 12 : u(30),
                  borderRadius: isMobile ? "10px" : u(10),
                  padding: isTiny
                    ? "10px 10px"
                    : isMobile
                      ? "10px 14px"
                      : `0 ${uMin(44, 24)} 0 ${uMin(25, 16)}`,
                  overflow: "hidden",
                  minWidth: 0,
                }}
              >
                <Text
                  c="#51473B"
                  style={{
                    fontSize: isTiny
                      ? "12px"
                      : isMobile
                        ? "13px"
                        : uMin(20, 12),
                    lineHeight: 1.2,
                    minWidth: 0,
                    flex: "1 1 auto",
                  }}
                >
                  Autograph Fee
                </Text>

                <Flex
                  align="center"
                  gap={isTiny ? 8 : 14}
                  style={{ flexShrink: 0 }}
                >
                  <Text
                    c="#171717"
                    fw={800}
                    style={{
                      fontSize: isTiny
                        ? "16px"
                        : isMobile
                          ? "19px"
                          : uMin(32, 18),
                      lineHeight: 1,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {currentFee}
                  </Text>

                  <UnstyledButton
                    aria-label="Edit autograph fee"
                    className="action"
                    onClick={openEdit}
                    style={{
                      color: C.brown,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      padding: 4,
                    }}
                  >
                    <Ico icon={FaEdit} n={24} min={isTiny ? 15 : 18} />
                  </UnstyledButton>
                </Flex>
              </Flex>

              {/* TITLE + SEARCH + FILTER */}
              <Flex
                align="center"
                justify="space-between"
                wrap="wrap"
                gap={10}
                style={{
                  marginTop: isMobile ? 18 : u(30),
                  minHeight: isMobile ? "auto" : uMin(42, 36),
                  flexShrink: 0,
                }}
              >
                <Text
                  c={C.cream}
                  fw={600}
                  style={{
                    fontSize: isMobile ? "17px" : uMin(34, 17),
                    lineHeight: 1.2,
                  }}
                >
                  Autograph Fee History
                </Text>

                <Flex
                  align="center"
                  wrap="wrap"
                  gap={10}
                  style={{
                    maxWidth: "100%",
                    width: isMobile ? "100%" : "auto",
                  }}
                >
                  <TextInput
                    placeholder="Search"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.currentTarget.value)}
                    leftSection={<Ico icon={FaSearch} n={13} min={11} />}
                    style={{
                      flex: isMobile ? "1 1 130px" : "none",
                      minWidth: 0,
                    }}
                    styles={{
                      root: { width: isMobile ? "100%" : uMin(296, 190) },
                      input: {
                        height: isMobile ? 36 : uMin(42, 36),
                        minHeight: 0,
                        background: "#303030",
                        border: "none",
                        borderRadius: 999,
                        color: "#FFFFFF",
                        paddingLeft: isMobile ? 34 : `max(34px, ${u(44)})`,
                        fontSize: isMobile ? "12px" : uMin(16, 11),
                      },
                      section: {
                        color: C.cream,
                        width: isMobile ? 34 : `max(34px, ${u(44)})`,
                      },
                    }}
                  />

                  <Menu shadow="md" width={165} position="bottom-end">
                    <Menu.Target>
                      <UnstyledButton
                        className="action"
                        style={{
                          minWidth: isMobile ? 96 : 110,
                          width: isMobile ? "auto" : uMin(122, 110),
                          height: isMobile ? 36 : uMin(42, 36),
                          borderRadius: 999,
                          background:
                            historyFilter === "ALL" ? "#303030" : C.active,
                          color: C.cream,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 8,
                          padding: "0 14px",
                          flexShrink: 0,
                        }}
                      >
                        <Ico icon={FaFilter} n={13} min={11} />
                        <Text
                          style={{
                            fontSize: isMobile ? "12px" : uMin(16, 11),
                            whiteSpace: "nowrap",
                          }}
                        >
                          {historyFilter === "ALL"
                            ? "Filter"
                            : activeFilterLabel}
                        </Text>
                      </UnstyledButton>
                    </Menu.Target>

                    <Menu.Dropdown
                      style={{
                        backgroundColor: "#2B2828",
                        border: `1px solid ${C.border}`,
                      }}
                    >
                      {FEE_FILTER_ITEMS.map((item) => (
                        <Menu.Item
                          key={item.value}
                          onClick={() => handleSelectFilter(item.value)}
                          style={{
                            color:
                              historyFilter === item.value
                                ? C.cream
                                : "#FFFFFF",
                            backgroundColor:
                              historyFilter === item.value
                                ? "rgba(145, 69, 31, 0.45)"
                                : "transparent",
                            fontSize: "12px",
                          }}
                        >
                          {item.label}
                        </Menu.Item>
                      ))}
                    </Menu.Dropdown>
                  </Menu>
                </Flex>
              </Flex>

              {/* TABLE */}
              <Box
                className="hide-scrollbar"
                style={{
                  flex: 1,
                  minHeight: 0,
                  minWidth: 0,
                  marginTop: isMobile ? 14 : u(24),
                  overflowY: "auto",
                  overflowX: "auto",
                }}
              >
                {loading ? (
                  <Flex justify="center" py="xl">
                    <Loader color={C.cream} size="sm" />
                  </Flex>
                ) : error ? (
                  <Text
                    ta="center"
                    c="#FF6B6B"
                    py="xl"
                    style={{ fontSize: uMin(18, 11) }}
                  >
                    {error}
                  </Text>
                ) : (
                  <Table
                    withRowBorders={false}
                    verticalSpacing={0}
                    horizontalSpacing={0}
                    styles={{
                      table: {
                        width: "100%",
                        minWidth: isCompact ? 560 : 520,
                        tableLayout: isCompact ? "auto" : "fixed",
                        borderCollapse: "collapse",
                      },
                      th: {
                        height: isMobile ? 34 : uMin(34, 28),
                        padding: isCompact ? "0 8px" : 0,
                        color: C.cream,
                        fontSize: isMobile ? "13px" : uMin(27, 13),
                        fontWeight: 600,
                        whiteSpace: "nowrap",
                        textAlign: "left",
                        borderBottom: "none",
                      },
                      td: {
                        height: isMobile ? 64 : uMin(97, 68),
                        padding: isCompact ? "0 8px" : 0,
                        verticalAlign: "middle",
                        whiteSpace: "nowrap",
                        borderTop: "none",
                        borderBottom: `1px solid ${C.border}`,
                      },
                    }}
                  >
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th w={isCompact ? "auto" : "42.7%"}>
                          Autograph Fee
                        </Table.Th>
                        <Table.Th w={isCompact ? "auto" : "46.9%"}>
                          Updated By
                        </Table.Th>
                        <Table.Th
                          w={isCompact ? "auto" : "10.4%"}
                          style={{ textAlign: "center" }}
                        >
                          Date
                        </Table.Th>
                      </Table.Tr>
                    </Table.Thead>

                    <Table.Tbody>
                      {visibleHistory.map((row) => (
                        <Table.Tr key={row.id}>
                          <Table.Td>
                            <Text
                              c="#B85A2A"
                              style={{
                                fontSize: isMobile ? "13px" : uMin(22, 12),
                              }}
                            >
                              {row.fee}
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Text
                              c={C.white}
                              style={{
                                fontSize: isMobile ? "12px" : uMin(17, 11),
                              }}
                            >
                              {row.updatedBy}
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Text
                              c={C.white}
                              ta="center"
                              style={{
                                fontSize: isMobile ? "12px" : uMin(17, 11),
                              }}
                            >
                              {row.date}
                            </Text>
                          </Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                )}

                {!loading && !error && visibleHistory.length === 0 && (
                  <Text
                    ta="center"
                    c={C.muted}
                    py="xl"
                    style={{ fontSize: uMin(18, 11) }}
                  >
                    No history found.
                  </Text>
                )}
              </Box>
            </Box>

            {/* PAGINATION */}
            <Pagination
              page={currentPage}
              totalPages={totalPages}
              onChange={setActivePage}
            />
          </>
        )}

        {/* ================= SCREEN 2: EDIT ================= */}
        {view === "edit" && (
          <Box
            bg={C.panel}
            style={{
              flex: "0 0 auto",
              minHeight: isMobile ? 250 : uMin(394, 300),
              padding: isMobile
                ? "18px 16px 22px"
                : isCompact
                  ? "24px 24px 28px"
                  : `${u(38)} ${u(30)} ${u(32)}`,
              borderRadius: isMobile ? "16px" : u(12),
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            }}
          >
            <Text
              c={C.cream}
              fw={600}
              style={{
                fontSize: isMobile ? "18px" : uMin(34, 17),
                lineHeight: 1.2,
              }}
            >
              Updated Autograph Fee
            </Text>

            <TextInput
              aria-label="Updated autograph fee"
              placeholder="$12"
              value={fee}
              onChange={(e) => handleFeeChange(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleUpdate();
              }}
              styles={{
                root: { marginTop: isMobile ? 16 : u(30), flexShrink: 0 },
                input: {
                  height: isMobile ? 40 : uMin(48, 38),
                  minHeight: 0,
                  background: C.bg,
                  border: "none",
                  borderRadius: u(4),
                  color: "#FFFFFF",
                  fontSize: isMobile ? "13px" : uMin(18, 12),
                  paddingLeft: isMobile ? 14 : u(25),
                },
              }}
            />

            {saveError && (
              <Text c="#FF6B6B" mt={8} style={{ fontSize: uMin(16, 11) }}>
                {saveError}
              </Text>
            )}

            <Flex
              wrap="wrap"
              style={{
                marginTop: isMobile ? 28 : uMin(119, 44),
                gap: isMobile ? 12 : u(24),
                flexShrink: 0,
              }}
            >
              <Button
                className="action"
                onClick={handleUpdate}
                loading={saving}
                w={isMobile ? "100%" : uMin(249, 150)}
                h={isMobile ? 38 : uMin(51, 38)}
                radius={u(3)}
                styles={{
                  root: {
                    background: C.brown,
                    color: C.white,
                    fontSize: isMobile ? "13px" : uMin(19, 12),
                    fontWeight: 400,
                    minWidth: 110,
                  },
                }}
              >
                Update Fee
              </Button>

              <Button
                className="action"
                onClick={() => setView("list")}
                w={isMobile ? "100%" : uMin(252, 150)}
                h={isMobile ? 38 : uMin(51, 38)}
                radius={u(3)}
                styles={{
                  root: {
                    background: C.bg,
                    color: C.white,
                    fontSize: isMobile ? "13px" : uMin(19, 12),
                    fontWeight: 400,
                    minWidth: 110,
                  },
                }}
              >
                Cancel
              </Button>
            </Flex>
          </Box>
        )}
      </Box>

      {/* ================= SCREEN 3: SUCCESS POPUP ================= */}
      <Modal
        opened={successOpen}
        onClose={handleOkay}
        withCloseButton={false}
        centered
        padding={0}
        radius={u(12)}
        size="auto"
        overlayProps={{ color: "#000", backgroundOpacity: 0.6, blur: 0 }}
        styles={{
          content: {
            background: C.cream,
            flex: "0 0 auto",
            width: uMin(610, 320),
            minWidth: 300,
            maxWidth: "92vw",
            minHeight: isMobile ? 230 : uMin(370, 250),
          },
          body: { height: "100%" },
        }}
      >
        <Stack
          align="center"
          justify="flex-start"
          gap={0}
          h="100%"
          style={{
            paddingTop: isMobile ? 28 : u(60),
            paddingBottom: isMobile ? 24 : u(32),
            paddingInline: 16,
          }}
        >
          <Ico icon={MdOutlineVerified} n={64} min={40} color="#3B2A1A" />

          <Text
            c="#1F1F1F"
            ta="center"
            style={{
              marginTop: isMobile ? 16 : u(30),
              fontSize: isMobile ? "15px" : uMin(22, 13),
              lineHeight: 1.5,
            }}
          >
            Autograph fee plan has been
            <br />
            Updated successfully
          </Text>

          <Button
            className="action"
            onClick={handleOkay}
            w={isMobile ? 130 : uMin(160, 110)}
            h={isMobile ? 36 : uMin(50, 36)}
            radius={u(2)}
            style={{ marginTop: isMobile ? 22 : u(40) }}
            styles={{
              root: {
                background: C.brown,
                color: C.white,
                fontSize: isMobile ? "13px" : uMin(19, 12),
                fontWeight: 400,
                minWidth: 90,
                outline: "none",
                boxShadow: `0 ${u(10)} ${u(18)} rgba(0,0,0,0.35)`,
              },
            }}
          >
            Okay
          </Button>
        </Stack>
      </Modal>
    </ReaderLayout>
  );
}
