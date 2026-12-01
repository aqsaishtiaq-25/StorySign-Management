import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box,
  Flex,
  Text,
  UnstyledButton,
  Group,
  TextInput,
  Avatar,
  SimpleGrid,
  Table,
  ActionIcon,
  Loader,
  Menu,
} from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";

import { MdSearch } from "react-icons/md";

import {
  FiFilter,
  FiClipboard,
  FiLoader,
  FiXCircle,
  FiCheckCircle,
  FiEye,
} from "react-icons/fi";

import ReaderLayout from "./ReaderLayout";
import { useAvatarSrc } from "./useAvatarSrc";
import Pagination from "./Pagination";
import {
  getAutographRequests,
  getAutographRequestStats,
  getUsers,
  type AutographStats,
} from "../api";

type RequestStatus = "Pending" | "In progress" | "Delivered" | "Rejected";
type RequestFilterValue =
  | "ALL"
  | "PENDING"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "REJECTED";

interface RequestRow {
  id: string;
  shortId: string;
  readerName: string;
  readerAvatar: string;
  authorName: string;
  authorAvatar: string;
  book: string;
  date: string;
  status: RequestStatus;
}

const REQUEST_FILTER_ITEMS: { value: RequestFilterValue; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "PENDING", label: "Pending" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "COMPLETED", label: "Completed" },
  { value: "REJECTED", label: "Rejected" },
];

function formatDate(value: unknown) {
  if (!value) return "-";
  const d = new Date(String(value));
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function fullName(u: any) {
  if (!u) return "Unknown";
  return `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() || "Unknown";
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

// Backend status (PENDING / IN_PROGRESS / COMPLETED / REJECTED) -> UI label
function statusLabel(raw: unknown): RequestStatus {
  const s = String(raw ?? "").toUpperCase();
  if (s === "COMPLETED") return "Delivered";
  if (s === "REJECTED") return "Rejected";
  if (s === "IN_PROGRESS") return "In progress";
  return "Pending";
}

function toRow(r: any, avatarById: Map<string, string>): RequestRow {
  const readerId = String(r.reader?.id ?? r.readerId ?? "");
  const authorId = String(r.author?.id ?? r.authorId ?? "");

  return {
    id: String(r.id),
    shortId: String(r.id).slice(0, 8),
    readerName: fullName(r.reader),
    readerAvatar: r.reader?.avatarUrl || avatarById.get(readerId) || "",
    authorName: fullName(r.author),
    authorAvatar: r.author?.avatarUrl || avatarById.get(authorId) || "",
    book: r.ebook?.title ?? "-",
    date: formatDate(r.createdAt),
    status: statusLabel(r.status),
  };
}

export default function RequestsManagement() {
  const navigate = useNavigate();
  const isCompact = useMediaQuery("(max-width: 900px)");
  const isMobile = useMediaQuery("(max-width: 600px)");

  const [rows, setRows] = useState<RequestRow[]>([]);
  const [stats, setStats] = useState<AutographStats | null>(null);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [tableSearch, setTableSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<RequestFilterValue>("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const PAGE_SIZE = 4;

  const innerContainerBg = "#211E1E";
  const accentCardBg = "#FFE8B6";
  const numberColor = "#2A1005";

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(tableSearch);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [tableSearch]);

  // Stats: sirf ek baar
  useEffect(() => {
    getAutographRequestStats()
      .then(setStats)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Could not load stats"),
      );
  }, []);

  // Requests: page, debouncedSearch aur statusFilter ke mutabiq backend se
  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError("");

        const [res, usersRes] = await Promise.all([
          getAutographRequests({
            page,
            limit: PAGE_SIZE,
            search: debouncedSearch,
            ...(statusFilter !== "ALL" ? { status: statusFilter } : {}),
          }),
          getUsers(1, 100).catch(() => null),
        ]);

        const items: any[] = Array.isArray(res)
          ? res
          : (res?.data ?? res?.items ?? res?.requests ?? []);
        const v: any = usersRes;
        const rawUsers = Array.isArray(v)
          ? v
          : (v?.data?.items ?? v?.data ?? v?.items ?? v?.users ?? []);
        const avatarById = new Map<string, string>();
        if (Array.isArray(rawUsers)) {
          rawUsers.forEach((u: any) => {
            if (u?.id && u?.avatarUrl) {
              avatarById.set(String(u.id), u.avatarUrl);
            }
          });
        }

        if (!cancelled) {
          setRows(items.map((r) => toRow(r, avatarById)));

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
  }, [page, debouncedSearch, statusFilter]);

  const pick = (...keys: string[]) => {
    for (const k of keys) {
      const v = stats?.[k];
      if (v !== undefined && v !== null) return Number(v);
    }
    return 0;
  };

  const statCards = [
    { title: "Total Requests", value: pick("total"), icon: FiClipboard },
    {
      title: "In Progress Requests",
      value: pick("inProgress", "in_progress", "inprogress"),
      icon: FiLoader,
    },
    { title: "Rejected Requests", value: pick("rejected"), icon: FiXCircle },
    {
      title: "Completed Requests",
      value: pick("completed"),
      icon: FiCheckCircle,
    },
  ];

  const handleSelectFilter = (next: RequestFilterValue) => {
    setStatusFilter(next);
    setPage(1);
  };

  const activeFilterLabel =
    REQUEST_FILTER_ITEMS.find((item) => item.value === statusFilter)?.label ??
    "Filter";

  const getStatusStyle = (status: RequestStatus) => {
    if (status === "Delivered") {
      return {
        backgroundColor: "rgba(0, 110, 35, 0.4)",
        color: "#00D639",
        border: "1px solid rgba(0, 214, 57, 0.7)",
      };
    }

    if (status === "Rejected") {
      return {
        backgroundColor: "rgba(170, 20, 20, 0.4)",
        color: "#FF2B2B",
        border: "1px solid rgba(255, 43, 43, 0.6)",
      };
    }

    return {
      backgroundColor: "rgba(200, 185, 150, 0.3)",
      color: accentCardBg,
      border: "1px solid rgba(255,232,182,0.6)",
    };
  };

  const thStyle = {
    color: accentCardBg,
    fontSize: isCompact ? "12px" : "14px",
    fontWeight: 600,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottom: "none",
    whiteSpace: "nowrap" as const,
  };

  const tdStyle = {
    borderBottom: "1px solid rgba(255,255,255,0.12)",
    whiteSpace: "nowrap" as const,
  };

  const renderPerson = (name: string, avatar: string) => {
    const [first, ...rest] = name.split(" ");

    return (
      <Group gap={8} wrap="nowrap">
        <UserAvatar url={avatar} name={name} size={32} />

        <Text size="11px" c="#FFFFFF" style={{ lineHeight: 1.25 }}>
          {first}
          <br />
          {rest.join(" ")}
        </Text>
      </Group>
    );
  };

  return (
    <ReaderLayout title="Autograph Requests" activePage="requests">
      <Box
        style={{
          backgroundColor: innerContainerBg,
          borderRadius: isMobile ? "16px" : "20px",
          flex: 1,
          minHeight: 0,
          padding: isMobile ? "12px" : "20px",
          boxSizing: "border-box",
          overflowY: "auto",
          overflowX: "hidden",
          display: "flex",
          flexDirection: "column",
          gap: isMobile ? "12px" : "16px",
        }}
      >
        <SimpleGrid
          cols={{ base: 1, xs: 2, lg: 4 }}
          spacing={isMobile ? "xs" : "md"}
          style={{ flexShrink: 0 }}
        >
          {statCards.map((card) => {
            const CardIcon = card.icon;

            return (
              <Box
                key={card.title}
                style={{
                  backgroundColor: accentCardBg,
                  borderRadius: "14px",
                  padding: isMobile ? "10px 12px" : "12px 14px",
                  minWidth: 0,
                }}
              >
                <Group
                  justify="space-between"
                  align="flex-start"
                  wrap="nowrap"
                  gap={8}
                >
                  <Box style={{ minWidth: 0 }}>
                    <Text size="12px" c={numberColor} fw={600} truncate>
                      {card.title}
                    </Text>

                    <Text
                      size={isMobile ? "19px" : "22px"}
                      fw={800}
                      c={numberColor}
                      mt={2}
                    >
                      {card.value.toLocaleString()}
                    </Text>
                  </Box>

                  <Box style={{ flexShrink: 0 }}>
                    <CardIcon size={18} color={numberColor} />
                  </Box>
                </Group>
              </Box>
            );
          })}
        </SimpleGrid>

        <Flex
          justify="space-between"
          align="center"
          wrap="wrap"
          gap={10}
          style={{ flexShrink: 0 }}
        >
          <Text size={isMobile ? "18px" : "22px"} fw={700} c={accentCardBg}>
            All Requests
          </Text>

          <Group gap={10} wrap="wrap" style={{ maxWidth: "100%" }}>
            <TextInput
              placeholder="Search"
              value={tableSearch}
              onChange={(event) => setTableSearch(event.currentTarget.value)}
              leftSection={<MdSearch size={17} color="#D0D0D0" />}
              style={{ flex: isMobile ? "1 1 150px" : "none", minWidth: 0 }}
              styles={{
                input: {
                  width: isMobile ? "100%" : "220px",
                  minWidth: isMobile ? "120px" : "auto",
                  height: "36px",
                  backgroundColor: "#383838",
                  border: "none",
                  borderRadius: "20px",
                  color: "#FFFFFF",
                  paddingLeft: "36px",
                  fontSize: "12px",
                },
              }}
            />

            <Menu shadow="md" width={160} position="bottom-end">
              <Menu.Target>
                <UnstyledButton style={{ flexShrink: 0 }}>
                  <Box
                    px={16}
                    style={{
                      height: 36,
                      borderRadius: "20px",
                      backgroundColor:
                        statusFilter === "ALL" ? "#383838" : "#91451F",
                      display: "flex",
                      alignItems: "center",
                      gap: 7,
                    }}
                  >
                    <FiFilter size={15} color="#E0E0E0" />

                    <Text
                      size="12px"
                      c="#E0E0E0"
                      fw={500}
                      style={{ whiteSpace: "nowrap" }}
                    >
                      {statusFilter === "ALL" ? "Filter" : activeFilterLabel}
                    </Text>
                  </Box>
                </UnstyledButton>
              </Menu.Target>

              <Menu.Dropdown
                style={{
                  backgroundColor: "#2B2828",
                  border: "1px solid #45413D",
                }}
              >
                {REQUEST_FILTER_ITEMS.map((item) => (
                  <Menu.Item
                    key={item.value}
                    onClick={() => handleSelectFilter(item.value)}
                    style={{
                      color:
                        statusFilter === item.value ? accentCardBg : "#FFFFFF",
                      backgroundColor:
                        statusFilter === item.value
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
          </Group>
        </Flex>

        <Box
          style={{
            flex: 1,
            minHeight: 0,
            minWidth: 0,
            overflowX: "auto",
            overflowY: "auto",
          }}
        >
          {loading ? (
            <Flex justify="center" py="xl">
              <Loader color={accentCardBg} size="sm" />
            </Flex>
          ) : error ? (
            <Text ta="center" c="#FF6B6B" size="sm" py="xl">
              {error}
            </Text>
          ) : (
            <Table
              verticalSpacing={8}
              horizontalSpacing={isCompact ? "xs" : 6}
              style={{
                color: "#CCCCCC",
                fontSize: "12px",
                width: "100%",
                minWidth: isCompact ? 680 : "100%",
                tableLayout: isCompact ? "auto" : "fixed",
              }}
            >
              <Table.Thead>
                <Table.Tr style={{ borderBottom: "none" }}>
                  <Table.Th
                    style={{ ...thStyle, width: isCompact ? "auto" : "11%" }}
                  >
                    ID
                  </Table.Th>
                  <Table.Th
                    style={{ ...thStyle, width: isCompact ? "auto" : "18%" }}
                  >
                    Reader
                  </Table.Th>
                  <Table.Th
                    style={{ ...thStyle, width: isCompact ? "auto" : "18%" }}
                  >
                    Author
                  </Table.Th>
                  <Table.Th
                    style={{ ...thStyle, width: isCompact ? "auto" : "16%" }}
                  >
                    Book
                  </Table.Th>
                  <Table.Th
                    style={{ ...thStyle, width: isCompact ? "auto" : "15%" }}
                  >
                    Date
                  </Table.Th>
                  <Table.Th
                    style={{ ...thStyle, width: isCompact ? "auto" : "12%" }}
                  >
                    Status
                  </Table.Th>
                  <Table.Th
                    style={{
                      ...thStyle,
                      width: isCompact ? "auto" : "10%",
                      textAlign: "right",
                      paddingRight: 8,
                    }}
                  >
                    Action
                  </Table.Th>
                </Table.Tr>
              </Table.Thead>

              <Table.Tbody>
                {rows.map((request) => (
                  <Table.Tr key={request.id} style={{ borderBottom: "none" }}>
                    <Table.Td c="#E0E0E0" py={10} style={tdStyle}>
                      {request.shortId}
                    </Table.Td>

                    <Table.Td py={10} style={tdStyle}>
                      {renderPerson(request.readerName, request.readerAvatar)}
                    </Table.Td>

                    <Table.Td py={10} style={tdStyle}>
                      {renderPerson(request.authorName, request.authorAvatar)}
                    </Table.Td>

                    <Table.Td
                      c="#FFFFFF"
                      fw={500}
                      py={10}
                      style={{
                        ...tdStyle,
                        maxWidth: isCompact ? 160 : "none",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {request.book}
                    </Table.Td>

                    <Table.Td c="#E0E0E0" py={10} style={tdStyle}>
                      {request.date}
                    </Table.Td>

                    <Table.Td py={10} style={tdStyle}>
                      <Box
                        px={10}
                        py={4}
                        style={{
                          ...getStatusStyle(request.status),
                          borderRadius: "6px",
                          display: "inline-block",
                          fontSize: "10px",
                          fontWeight: 500,
                          lineHeight: 1.1,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {request.status}
                      </Box>
                    </Table.Td>

                    <Table.Td py={10} style={tdStyle}>
                      <Group justify="flex-end" wrap="nowrap">
                        <ActionIcon
                          variant="transparent"
                          size={32}
                          radius="xl"
                          onClick={() =>
                            navigate(`/request-detail/${request.id}`)
                          }
                          style={{
                            backgroundColor: "transparent",
                            border: "1px solid rgba(255,232,182,0.75)",
                            color: accentCardBg,
                            flexShrink: 0,
                          }}
                        >
                          <FiEye size={15} />
                        </ActionIcon>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}

          {!loading && !error && rows.length === 0 && (
            <Text ta="center" c="#B8B4B0" size="sm" py="xl">
              No requests found.
            </Text>
          )}
        </Box>
      </Box>

      <Pagination page={page} totalPages={totalPages} onChange={setPage} />
    </ReaderLayout>
  );
}
