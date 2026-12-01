import { useEffect, useState } from "react";
import {
  Avatar,
  Box,
  Button,
  Flex,
  Group,
  Loader,
  Menu,
  Modal,
  Select,
  SimpleGrid,
  Table,
  Text,
  Textarea,
  TextInput,
  UnstyledButton,
} from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import type { IconType } from "react-icons";
import {
  FaSearch,
  FaFilter,
  FaUsers,
  FaUserClock,
  FaUserSlash,
  FaUserCog,
  FaRegEye,
  FaPlus,
} from "react-icons/fa";

import ReaderLayout from "./ReaderLayout";
import { useAvatarSrc } from "./useAvatarSrc";
import Pagination from "./Pagination";
import {
  getMyProfile,
  getSupportQueries,
  getSupportQueryStats,
  getSupportQueryById,
  createSupportQuery,
  updateSupportQuery,
  deleteSupportQuery,
  getUserById,
  type ApiSupportQuery,
  type SupportQueryStats,
} from "../api";

/* ---------------- colors ---------------- */
const C = {
  panel: "#211E1E",
  cream: "#FFE8B6",
  active: "#91451F",
  border: "#45413D",
  white: "#F7E5D7",
  muted: "#C9C3B6",
  field: "#303030",
  number: "#2A1005",
};

/* ---------------- types ---------------- */
type QueryStatus = "Pending" | "In Process" | "Resolved";
type StatusFilterValue = "ALL" | "PENDING" | "IN_PROCESS" | "RESOLVED";

type QueryRow = {
  id: string;
  name: string;
  avatar: string;
  role: string;
  subject: string;
  status: QueryStatus;
};

type StatItem = {
  label: string;
  value: string;
  icon: IconType;
};

const PAGE_SIZE = 4;

const statusStyle: Record<
  QueryStatus,
  { color: string; border: string; bg: string }
> = {
  Pending: {
    color: "#E65A5A",
    border: "#E65A5A",
    bg: "rgba(230, 90, 90, 0.12)",
  },
  "In Process": { color: "#E8DCC8", border: "#77716B", bg: "#303030" },
  Resolved: {
    color: "#45C165",
    border: "#45C165",
    bg: "rgba(69, 193, 101, 0.12)",
  },
};

const STATUS_OPTIONS = [
  { value: "PENDING", label: "Pending" },
  { value: "IN_PROCESS", label: "In Process" },
  { value: "RESOLVED", label: "Resolved" },
];

const FILTER_ITEMS: { value: StatusFilterValue; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "PENDING", label: "Pending" },
  { value: "IN_PROCESS", label: "In Process" },
  { value: "RESOLVED", label: "Resolved" },
];

const modalStyles = {
  content: { background: C.panel, borderRadius: 16, maxWidth: "94vw" },
  header: { background: C.panel },
  title: { color: C.cream, fontSize: 20, fontWeight: 600 },
  close: { color: C.cream },
};

const inputStyles = {
  label: { color: C.cream, marginBottom: 6, fontSize: 14 },
  input: {
    background: C.field,
    border: `1px solid ${C.border}`,
    color: "#FFFFFF",
    borderRadius: 8,
  },
};

/* ---------------- helpers ---------------- */

function toStatus(raw: unknown): QueryStatus {
  const s = String(raw ?? "")
    .toUpperCase()
    .replace(/[\s-]/g, "_");
  if (s === "RESOLVED" || s === "COMPLETED" || s === "CLOSED") {
    return "Resolved";
  }
  if (s === "IN_PROGRESS" || s === "IN_PROCESS" || s === "PROCESSING") {
    return "In Process";
  }
  return "Pending";
}

function fullName(u: any) {
  if (!u) return "Unknown";
  return `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() || "Unknown";
}

function capitalize(s: unknown) {
  const v = String(s ?? "");
  return v ? v.charAt(0).toUpperCase() + v.slice(1).toLowerCase() : "-";
}

function formatMinutes(m: number) {
  if (!m) return "0 m";
  if (m < 60) return `${Math.round(m)} m`;
  if (m < 1440) return `${(m / 60).toFixed(1).replace(/\.0$/, "")} h`;
  return `${(m / 1440).toFixed(1).replace(/\.0$/, "")} d`;
}

function formatDate(iso: string) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "-";
  const day = String(d.getDate()).padStart(2, "0");
  const month = d.toLocaleString("en-GB", { month: "short" });
  return `${day} ${month}, ${d.getFullYear()}`;
}

/* ---------------- chhote reusable components ---------------- */

function StatCard({
  label,
  value,
  icon: Icon,
  isMobile = false,
}: StatItem & { isMobile?: boolean }) {
  return (
    <Box
      style={{
        backgroundColor: C.cream,
        borderRadius: 14,
        padding: isMobile ? "10px 12px" : "12px 14px",
        minWidth: 0,
      }}
    >
      <Group justify="space-between" align="flex-start" gap={6} wrap="nowrap">
        <Box style={{ minWidth: 0 }}>
          <Text size="12px" c={C.number} fw={600} truncate>
            {label}
          </Text>

          <Text size={isMobile ? "18px" : "22px"} fw={800} c={C.number} mt={2}>
            {value}
          </Text>
        </Box>

        <Icon size={18} color={C.number} style={{ flexShrink: 0 }} />
      </Group>
    </Box>
  );
}

function StatusBadge({ status }: { status: QueryStatus }) {
  const s = statusStyle[status];
  return (
    <Box
      component="span"
      style={{
        display: "inline-flex",
        alignItems: "center",
        height: 26,
        padding: "0 10px",
        borderRadius: 4,
        border: `1px solid ${s.border}`,
        background: s.bg,
        color: s.color,
        fontSize: 12,
        lineHeight: 1,
        whiteSpace: "nowrap",
      }}
    >
      {status}
    </Box>
  );
}

const initialsOf = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("") || "?";

function UserAvatar({
  url,
  name,
  size = 34,
}: {
  url?: string | null;
  name: string;
  size?: number;
}) {
  const src = useAvatarSrc(url);
  return (
    <Avatar
      src={src}
      radius="xl"
      size={size}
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

/* ---------------- query detail modal (admin) ---------------- */

function QueryDetailModal({
  queryId,
  userName,
  onClose,
  onChanged,
}: {
  queryId: string | null;
  userName: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const isMobile = useMediaQuery("(max-width: 600px)");
  const [item, setItem] = useState<ApiSupportQuery | null>(null);
  const [status, setStatus] = useState<string | null>("PENDING");
  const [reply, setReply] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!queryId) return;
    setItem(null);
    setLoading(true);
    setError("");
    getSupportQueryById(queryId)
      .then((res: any) => {
        const q: ApiSupportQuery = res?.data ?? res;
        setItem(q);
        setStatus(q.status);
        setReply(q.adminReply ?? "");
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load"))
      .finally(() => setLoading(false));
  }, [queryId]);

  async function handleSave() {
    if (!queryId || !status) return;
    try {
      setSaving(true);
      setError("");
      await updateSupportQuery(queryId, {
        status,
        ...(reply.trim() ? { adminReply: reply.trim() } : {}),
      });
      onChanged();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!queryId || !window.confirm("Delete this query?")) return;
    try {
      setSaving(true);
      setError("");
      await deleteSupportQuery(queryId);
      onChanged();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      opened={!!queryId}
      onClose={onClose}
      title="Query Details"
      centered
      size={520}
      styles={modalStyles}
      overlayProps={{ backgroundOpacity: 0.6, blur: 2 }}
    >
      <style>{`
        .sq-option { color: ${C.white}; }
        .sq-option:hover, .sq-option[data-combobox-selected] { background: ${C.active}; }
      `}</style>

      {loading || !item ? (
        <Flex justify="center" py="md">
          {error ? (
            <Text c="#FF6B6B" size="sm">
              {error}
            </Text>
          ) : (
            <Loader color={C.cream} size="sm" />
          )}
        </Flex>
      ) : (
        <Flex direction="column" gap={14}>
          <Flex
            direction={isMobile ? "column" : "row"}
            align={isMobile ? "flex-start" : "center"}
            justify="space-between"
            gap={8}
          >
            <Text size="sm" c={C.muted}>
              From:{" "}
              <Text span c={C.white}>
                {userName}
              </Text>
            </Text>
            <StatusBadge status={toStatus(item.status)} />
          </Flex>

          <Box
            style={{
              background: C.field,
              borderRadius: 10,
              padding: "12px 14px",
            }}
          >
            <Text fw={600} c={C.cream} size="15px">
              {item.subject}
            </Text>
            <Text
              size="14px"
              c={C.white}
              mt={6}
              style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}
            >
              {item.message}
            </Text>
            <Text size="12px" c={C.muted} mt={8}>
              {formatDate(item.createdAt)}
            </Text>
          </Box>

          <Select
            label="Status"
            data={STATUS_OPTIONS}
            value={status}
            onChange={setStatus}
            allowDeselect={false}
            classNames={{ option: "sq-option" }}
            styles={{
              ...inputStyles,
              dropdown: {
                background: C.field,
                border: `1px solid ${C.border}`,
              },
            }}
          />

          <Textarea
            label="Reply"
            placeholder="Write your reply"
            minRows={3}
            autosize
            value={reply}
            onChange={(e) => setReply(e.currentTarget.value)}
            styles={inputStyles}
          />

          {error && (
            <Text c="#FF6B6B" size="sm">
              {error}
            </Text>
          )}

          <Flex
            direction={isMobile ? "column-reverse" : "row"}
            justify="space-between"
            gap={10}
            mt={4}
          >
            <Button
              variant="outline"
              color="red"
              radius="xl"
              fullWidth={Boolean(isMobile)}
              onClick={handleDelete}
              disabled={saving}
            >
              Delete
            </Button>
            <Button
              radius="xl"
              fullWidth={Boolean(isMobile)}
              onClick={handleSave}
              loading={saving}
              styles={{ root: { background: C.active, color: "#FFFFFF" } }}
            >
              Save
            </Button>
          </Flex>
        </Flex>
      )}
    </Modal>
  );
}

/* ---------------- admin screen ---------------- */

function AdminQueries() {
  const isCompact = useMediaQuery("(max-width: 900px)");
  const isMobile = useMediaQuery("(max-width: 600px)");

  const [stats, setStats] = useState<SupportQueryStats | null>(null);
  const [rows, setRows] = useState<QueryRow[]>([]);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>("ALL");

  const [refresh, setRefresh] = useState(0);
  const [selected, setSelected] = useState<{ id: string; name: string } | null>(
    null,
  );

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    getSupportQueryStats()
      .then(setStats)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Could not load stats"),
      );
  }, [refresh]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError("");

        const res: any = await getSupportQueries({
          page,
          limit: PAGE_SIZE,
          search: debouncedSearch,
          ...(statusFilter !== "ALL" ? { status: statusFilter } : {}),
        });

        const items: any[] = Array.isArray(res)
          ? res
          : (res?.data ?? res?.items ?? res?.queries ?? []);

        const ids = [
          ...new Set(items.map((q) => q.userId).filter(Boolean)),
        ] as string[];

        const entries = await Promise.all(
          ids.map(async (id) => {
            try {
              const u: any = await getUserById(id);
              return [id, u?.data ?? u] as const;
            } catch {
              return [id, null] as const;
            }
          }),
        );
        const users = Object.fromEntries(entries);

        if (!cancelled) {
          setRows(
            items.map((q) => {
              const u = users[q.userId];
              return {
                id: String(q.id),
                name: fullName(u),
                avatar: u?.avatarUrl ?? "",
                role: capitalize(u?.role),
                subject: q.subject ?? "-",
                status: toStatus(q.status),
              };
            }),
          );

          const apiTotalPages =
            res?.pagination?.totalPages ??
            res?.meta?.totalPages ??
            res?.totalPages;
          if (typeof apiTotalPages === "number" && apiTotalPages > 0) {
            setTotalPages(apiTotalPages);
          } else {
            setTotalPages(
              Math.max(1, page + (items.length === PAGE_SIZE ? 1 : 0)),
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
  }, [page, debouncedSearch, statusFilter, refresh]);

  const statItems: StatItem[] = [
    {
      label: "Total Queries",
      value: String(stats?.totalQueries ?? 0),
      icon: FaUsers,
    },
    {
      label: "Pending Queries",
      value: String(stats?.pendingQueries ?? 0),
      icon: FaUserClock,
    },
    {
      label: "Resolution Rate",
      value: `${stats?.resolutionRate ?? 0}%`,
      icon: FaUserSlash,
    },
    {
      label: "Avg Time Response",
      value: formatMinutes(stats?.avgResponseTimeMinutes ?? 0),
      icon: FaUserCog,
    },
  ];

  const handleSelectFilter = (next: StatusFilterValue) => {
    setStatusFilter(next);
    setPage(1);
  };

  const activeFilterLabel =
    FILTER_ITEMS.find((item) => item.value === statusFilter)?.label ?? "Filter";

  return (
    <ReaderLayout title="Query Management" activePage="queries">
      <style>{`
        .hide-scrollbar { scrollbar-width: none; -ms-overflow-style: none; }
        .hide-scrollbar::-webkit-scrollbar { display: none; }
        .action:hover { opacity: .85; }
      `}</style>

      <Box
        bg={C.panel}
        style={{
          flex: 1,
          minHeight: 0,
          padding: isMobile ? "12px" : "20px",
          borderRadius: isMobile ? 16 : 20,
          display: "flex",
          flexDirection: "column",
          gap: isMobile ? "12px" : "16px",
          overflow: "hidden",
          boxSizing: "border-box",
          minWidth: 0,
        }}
      >
        <SimpleGrid
          cols={{ base: 1, xs: 2, md: 4 }}
          spacing={isMobile ? "xs" : "md"}
          style={{ flexShrink: 0 }}
        >
          {statItems.map((item) => (
            <StatCard key={item.label} {...item} isMobile={Boolean(isMobile)} />
          ))}
        </SimpleGrid>

        <Flex
          direction={isCompact ? "column" : "row"}
          align={isCompact ? "stretch" : "center"}
          justify="space-between"
          gap={isMobile ? 10 : 14}
          style={{ flexShrink: 0 }}
        >
          <Text
            size={isMobile ? "20px" : "26px"}
            fw={600}
            c={C.cream}
            style={{ lineHeight: 1.15 }}
          >
            All Queries
          </Text>

          <Flex
            direction={isMobile ? "column" : "row"}
            align={isMobile ? "stretch" : "center"}
            wrap="wrap"
            gap={isMobile ? 10 : 14}
          >
            <TextInput
              placeholder="Search"
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
              leftSection={<FaSearch size={13} color={C.cream} />}
              styles={{
                root: {
                  width: isMobile ? "100%" : isCompact ? 210 : 260,
                  flex: isMobile ? "1 1 100%" : undefined,
                },
                input: {
                  height: 38,
                  background: C.field,
                  border: "none",
                  borderRadius: 999,
                  color: "#FFFFFF",
                  paddingLeft: 38,
                  fontSize: 14,
                },
              }}
            />

            <Menu shadow="md" width={160} position="bottom-end">
              <Menu.Target>
                <UnstyledButton
                  className="action"
                  style={{
                    width: isMobile ? "100%" : undefined,
                    minWidth: 108,
                    padding: "0 14px",
                    height: 38,
                    borderRadius: 999,
                    background: statusFilter === "ALL" ? C.field : C.active,
                    color: C.cream,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    flexShrink: 0,
                  }}
                >
                  <FaFilter size={12} />
                  <Text size="14px">
                    {statusFilter === "ALL" ? "Filter" : activeFilterLabel}
                  </Text>
                </UnstyledButton>
              </Menu.Target>

              <Menu.Dropdown
                style={{
                  backgroundColor: C.panel,
                  border: `1px solid ${C.border}`,
                }}
              >
                {FILTER_ITEMS.map((item) => (
                  <Menu.Item
                    key={item.value}
                    onClick={() => handleSelectFilter(item.value)}
                    style={{
                      color: statusFilter === item.value ? C.cream : C.white,
                      backgroundColor:
                        statusFilter === item.value ? C.active : "transparent",
                      fontSize: "13px",
                    }}
                  >
                    {item.label}
                  </Menu.Item>
                ))}
              </Menu.Dropdown>
            </Menu>
          </Flex>
        </Flex>

        <Box
          className="hide-scrollbar"
          style={{
            flex: 1,
            minHeight: 0,
            overflowX: "auto",
            overflowY: "auto",
            width: "100%",
          }}
        >
          {loading ? (
            <Flex justify="center" py="xl">
              <Loader color={C.cream} size="sm" />
            </Flex>
          ) : error ? (
            <Text ta="center" c="#FF6B6B" size="sm" py="xl">
              {error}
            </Text>
          ) : (
            <Table
              verticalSpacing={0}
              horizontalSpacing={isMobile ? "xs" : 0}
              styles={{
                table: {
                  width: "100%",
                  minWidth: isMobile ? 520 : 560,
                  tableLayout: isMobile ? "auto" : "fixed",
                  borderCollapse: "collapse",
                },
                th: {
                  height: 38,
                  padding: isMobile ? "0 8px" : 0,
                  color: C.cream,
                  fontSize: isMobile ? 14 : 18,
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  textAlign: "left",
                  borderBottom: "none",
                },
                td: {
                  height: 66,
                  padding: isMobile ? "0 8px" : 0,
                  verticalAlign: "middle",
                  borderTop: "none",
                  borderBottom: `1px solid ${C.border}`,
                },
              }}
            >
              <Table.Thead>
                <Table.Tr>
                  <Table.Th w={isMobile ? undefined : "26%"}>
                    User Name
                  </Table.Th>
                  <Table.Th w={isMobile ? undefined : "19%"}>Role</Table.Th>
                  <Table.Th w={isMobile ? undefined : "25%"}>Subject</Table.Th>
                  <Table.Th w={isMobile ? undefined : "19%"}>Status</Table.Th>
                  <Table.Th w={isMobile ? undefined : "11%"}>Action</Table.Th>
                </Table.Tr>
              </Table.Thead>

              <Table.Tbody>
                {rows.map((row) => (
                  <Table.Tr key={row.id}>
                    <Table.Td>
                      <Flex align="center" gap={10}>
                        <UserAvatar
                          url={row.avatar}
                          name={row.name}
                          size={isMobile ? 32 : 38}
                        />

                        <Text
                          size={isMobile ? "13px" : "14px"}
                          c={C.white}
                          style={{
                            lineHeight: 1.2,
                            maxWidth: isMobile ? 130 : 100,
                            wordBreak: "break-word",
                          }}
                        >
                          {row.name}
                        </Text>
                      </Flex>
                    </Table.Td>

                    <Table.Td>
                      <Text
                        size={isMobile ? "13px" : "15px"}
                        c={C.muted}
                        style={{ whiteSpace: "nowrap" }}
                      >
                        {row.role}
                      </Text>
                    </Table.Td>

                    <Table.Td>
                      <Text
                        size={isMobile ? "13px" : "15px"}
                        c={C.white}
                        style={{
                          paddingRight: 12,
                          lineHeight: 1.25,
                          maxWidth: isMobile ? 160 : undefined,
                          wordBreak: "break-word",
                        }}
                      >
                        {row.subject}
                      </Text>
                    </Table.Td>

                    <Table.Td>
                      <StatusBadge status={row.status} />
                    </Table.Td>

                    <Table.Td>
                      <UnstyledButton
                        className="action"
                        aria-label="View query"
                        onClick={() =>
                          setSelected({ id: row.id, name: row.name })
                        }
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: "50%",
                          border: `1px solid ${C.muted}`,
                          color: C.muted,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <FaRegEye size={16} />
                      </UnstyledButton>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}

          {!loading && !error && rows.length === 0 && (
            <Text ta="center" c={C.muted} size="sm" py="xl">
              No queries found.
            </Text>
          )}
        </Box>
      </Box>

      <Pagination page={page} totalPages={totalPages} onChange={setPage} />

      <QueryDetailModal
        queryId={selected?.id ?? null}
        userName={selected?.name ?? ""}
        onClose={() => setSelected(null)}
        onChanged={() => setRefresh((n) => n + 1)}
      />
    </ReaderLayout>
  );
}

/* ---------------- reader / author screen ---------------- */

function MyQueries() {
  const isMobile = useMediaQuery("(max-width: 600px)");

  const [rows, setRows] = useState<ApiSupportQuery[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  const [viewing, setViewing] = useState<ApiSupportQuery | null>(null);

  const [creating, setCreating] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError("");
        const res: any = await getSupportQueries({
          page,
          limit: PAGE_SIZE,
        });
        const items: ApiSupportQuery[] = Array.isArray(res)
          ? res
          : (res?.data ?? []);
        if (!cancelled) {
          setRows(items);
          setTotalPages(res?.pagination?.totalPages ?? 1);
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
  }, [page, refresh]);

  function openCreate() {
    setSubject("");
    setMessage("");
    setFormError("");
    setCreating(true);
  }

  async function handleSend() {
    if (!subject.trim() || !message.trim()) {
      setFormError("Please enter both subject and message.");
      return;
    }
    try {
      setSending(true);
      setFormError("");
      await createSupportQuery({
        subject: subject.trim(),
        message: message.trim(),
      });
      setCreating(false);
      setPage(1);
      setRefresh((n) => n + 1);
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Could not send query");
    } finally {
      setSending(false);
    }
  }

  return (
    <ReaderLayout title="Support" activePage="queries">
      <style>{`
        .hide-scrollbar { scrollbar-width: none; -ms-overflow-style: none; }
        .hide-scrollbar::-webkit-scrollbar { display: none; }
        .action:hover { opacity: .85; }
      `}</style>

      <Box
        bg={C.panel}
        style={{
          flex: 1,
          minHeight: 0,
          padding: isMobile ? "14px 12px" : "24px 28px 18px",
          borderRadius: isMobile ? 16 : 20,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          boxSizing: "border-box",
          minWidth: 0,
        }}
      >
        <Flex
          direction={isMobile ? "column" : "row"}
          align={isMobile ? "stretch" : "center"}
          justify="space-between"
          gap={10}
          style={{ flexShrink: 0 }}
        >
          <Text
            size={isMobile ? "20px" : "26px"}
            fw={600}
            c={C.cream}
            style={{ lineHeight: 1.15 }}
          >
            My Queries
          </Text>

          <Button
            radius="xl"
            fullWidth={Boolean(isMobile)}
            leftSection={<FaPlus size={12} />}
            onClick={openCreate}
            styles={{
              root: { background: C.active, color: "#FFFFFF", height: 38 },
            }}
          >
            New Query
          </Button>
        </Flex>

        <Box
          className="hide-scrollbar"
          mt={14}
          style={{
            flex: 1,
            minHeight: 0,
            overflowX: "auto",
            overflowY: "auto",
            width: "100%",
          }}
        >
          {loading ? (
            <Flex justify="center" py="xl">
              <Loader color={C.cream} size="sm" />
            </Flex>
          ) : error ? (
            <Text ta="center" c="#FF6B6B" size="sm" py="xl">
              {error}
            </Text>
          ) : (
            <Table
              verticalSpacing={0}
              horizontalSpacing={isMobile ? "xs" : 0}
              styles={{
                table: {
                  width: "100%",
                  minWidth: isMobile ? 460 : 560,
                  tableLayout: isMobile ? "auto" : "fixed",
                  borderCollapse: "collapse",
                },
                th: {
                  height: 38,
                  padding: isMobile ? "0 8px" : 0,
                  color: C.cream,
                  fontSize: isMobile ? 14 : 18,
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  textAlign: "left",
                  borderBottom: "none",
                },
                td: {
                  height: 66,
                  padding: isMobile ? "0 8px" : 0,
                  verticalAlign: "middle",
                  borderTop: "none",
                  borderBottom: `1px solid ${C.border}`,
                },
              }}
            >
              <Table.Thead>
                <Table.Tr>
                  <Table.Th w={isMobile ? undefined : "38%"}>Subject</Table.Th>
                  <Table.Th w={isMobile ? undefined : "22%"}>Status</Table.Th>
                  <Table.Th w={isMobile ? undefined : "26%"}>Date</Table.Th>
                  <Table.Th w={isMobile ? undefined : "14%"}>Action</Table.Th>
                </Table.Tr>
              </Table.Thead>

              <Table.Tbody>
                {rows.map((row) => (
                  <Table.Tr key={row.id}>
                    <Table.Td>
                      <Text
                        size={isMobile ? "13px" : "15px"}
                        c={C.white}
                        style={{
                          paddingRight: 12,
                          lineHeight: 1.25,
                          wordBreak: "break-word",
                        }}
                      >
                        {row.subject}
                      </Text>
                    </Table.Td>

                    <Table.Td>
                      <StatusBadge status={toStatus(row.status)} />
                    </Table.Td>

                    <Table.Td>
                      <Text
                        size={isMobile ? "13px" : "15px"}
                        c={C.muted}
                        style={{ whiteSpace: "nowrap" }}
                      >
                        {formatDate(row.createdAt)}
                      </Text>
                    </Table.Td>

                    <Table.Td>
                      <UnstyledButton
                        className="action"
                        aria-label="View query"
                        onClick={() => setViewing(row)}
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: "50%",
                          border: `1px solid ${C.muted}`,
                          color: C.muted,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <FaRegEye size={16} />
                      </UnstyledButton>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}

          {!loading && !error && rows.length === 0 && (
            <Text ta="center" c={C.muted} size="sm" py="xl">
              No queries found.
            </Text>
          )}
        </Box>
      </Box>

      <Pagination page={page} totalPages={totalPages} onChange={setPage} />

      <Modal
        opened={creating}
        onClose={() => setCreating(false)}
        title="New Query"
        centered
        size={520}
        styles={modalStyles}
        overlayProps={{ backgroundOpacity: 0.6, blur: 2 }}
      >
        <Flex direction="column" gap={14}>
          <TextInput
            label="Subject"
            placeholder="What is your issue about?"
            value={subject}
            onChange={(e) => setSubject(e.currentTarget.value)}
            styles={inputStyles}
          />
          <Textarea
            label="Message"
            placeholder="Describe your issue"
            minRows={4}
            autosize
            value={message}
            onChange={(e) => setMessage(e.currentTarget.value)}
            styles={inputStyles}
          />

          {formError && (
            <Text c="#FF6B6B" size="sm">
              {formError}
            </Text>
          )}

          <Flex justify="flex-end" mt={4}>
            <Button
              radius="xl"
              fullWidth={Boolean(isMobile)}
              onClick={handleSend}
              loading={sending}
              styles={{ root: { background: C.active, color: "#FFFFFF" } }}
            >
              Send
            </Button>
          </Flex>
        </Flex>
      </Modal>

      <Modal
        opened={!!viewing}
        onClose={() => setViewing(null)}
        title="Query Details"
        centered
        size={520}
        styles={modalStyles}
        overlayProps={{ backgroundOpacity: 0.6, blur: 2 }}
      >
        {viewing && (
          <Flex direction="column" gap={14}>
            <Flex align="center" justify="space-between" gap={8} wrap="wrap">
              <Text size="sm" c={C.muted}>
                {formatDate(viewing.createdAt)}
              </Text>
              <StatusBadge status={toStatus(viewing.status)} />
            </Flex>

            <Box
              style={{
                background: C.field,
                borderRadius: 10,
                padding: "12px 14px",
              }}
            >
              <Text fw={600} c={C.cream} size="15px">
                {viewing.subject}
              </Text>
              <Text
                size="14px"
                c={C.white}
                mt={6}
                style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}
              >
                {viewing.message}
              </Text>
            </Box>

            <Box
              style={{
                border: `1px solid ${C.border}`,
                borderRadius: 10,
                padding: "12px 14px",
              }}
            >
              <Text size="13px" c={C.cream} fw={600}>
                Admin Reply
              </Text>
              <Text
                size="14px"
                c={viewing.adminReply ? C.white : C.muted}
                mt={6}
                style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}
              >
                {viewing.adminReply || "No reply yet."}
              </Text>
            </Box>
          </Flex>
        )}
      </Modal>
    </ReaderLayout>
  );
}

export default function SupportQueriesPage() {
  const [role, setRole] = useState<string | null>(() => {
    const saved = localStorage.getItem("role");
    return saved ? saved.toUpperCase() : null;
  });

  useEffect(() => {
    getMyProfile()
      .then((res: any) => {
        const u = res?.data ?? res?.user ?? res;
        if (u?.role) {
          const r = String(u.role).toUpperCase();
          localStorage.setItem("role", r);
          setRole(r);
        }
      })
      .catch(() => {});
  }, []);

  if (role === "ADMIN") {
    return <AdminQueries />;
  }

  return <MyQueries />;
}
