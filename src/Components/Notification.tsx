import { useEffect, useState } from "react";
import {
  Box,
  Flex,
  Loader,
  Modal,
  Select,
  Text,
  Textarea,
  TextInput,
  UnstyledButton,
} from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { FaSearch } from "react-icons/fa";
import { MdOutlineVerified } from "react-icons/md";

import ReaderLayout from "./ReaderLayout";
import Pagination from "./Pagination"; // path apne folder ke hisaab se theek kar lein
import { useLayoutSearch } from "./SearchContext";
import {
  getMyProfile,
  getNotifications,
  sendNotification,
  type NotificationQueryParams,
} from "../api";

/* ---------------- colors ---------------- */
const C = {
  bg: "#303030",
  panel: "#211E1E",
  cream: "#FFE8B6",
  brown: "#8C451F",
  active: "#91451F",
  border: "#45413D",
  white: "#F7E5D7",
  muted: "#C9C3B6",
};

/* ---------------- types ---------------- */
type NotificationItem = {
  id: string;
  title: string;
  message: string;
  date: string;
};

/** ek page par kitni notifications dikhani hain (design mein 7) */
const PAGE_SIZE = 7;

/** Dropdown ke options -> backend ki recipientType */
const RECIPIENTS = [
  { value: "AUTHOR", label: "Authors" },
  { value: "READER", label: "Readers" },
  { value: "ALL", label: "All Users" },
];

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

function formatDate(value: unknown) {
  if (!value) return "-";
  const d = new Date(String(value));
  if (isNaN(d.getTime())) return "-";
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${d.getFullYear()}`;
}

// Backend ki notification -> page ki row (kai field names sambhalta hai)
function toItem(n: any, index: number): NotificationItem {
  return {
    id: String(n.id ?? index),
    title: n.title ?? "-",
    message: n.message ?? n.body ?? n.content ?? "",
    date: formatDate(n.createdAt ?? n.date ?? n.updatedAt),
  };
}

// Response ma se list nikalna (data / items / notifications / seedha array)
function pickList(res: any): any[] {
  return Array.isArray(res)
    ? res
    : (res?.data ?? res?.items ?? res?.notifications ?? []);
}

// Khali fields ka message:
// ["recipients", "title", "message"] -> "Please enter recipients, title and message."
// ["title"]                          -> "Please enter title."
function requiredMessage(missing: string[]): string {
  if (missing.length === 0) return "";
  if (missing.length === 1) return `Please enter ${missing[0]}.`;
  const last = missing[missing.length - 1];
  return `Please enter ${missing.slice(0, -1).join(", ")} and ${last}.`;
}

/* ---------------- shared styles ---------------- */
const getSearchInputStyles = (isCompact: boolean, isMobile: boolean) => ({
  root: {
    width: isMobile ? "100%" : isCompact ? 220 : 280,
    flex: isMobile ? "1 1 100%" : undefined,
  },
  input: {
    height: isMobile ? 36 : 38,
    background: C.bg,
    border: "none",
    borderRadius: 999,
    color: "#FFFFFF",
    paddingLeft: 38,
    fontSize: isMobile ? 13 : 14,
  },
});

const fieldInput = (isMobile = false) => ({
  height: "clamp(36px, 5.2vh, 44px)",
  minHeight: 0,
  background: C.bg,
  border: "none",
  borderRadius: 4,
  color: "#FFFFFF",
  fontSize: isMobile ? 13 : 14,
  paddingLeft: isMobile ? 14 : 20,
});

const labelStyle = {
  fontSize: "clamp(15px, 2.2vh, 20px)",
  lineHeight: 1.1,
  marginTop: "clamp(10px, 2.4vh, 22px)",
  marginBottom: "clamp(6px, 1.2vh, 12px)",
};

/* ================= SCREEN 1: All Notifications ================= */

function NotificationList({
  onSend,
  canSend,
}: {
  onSend: () => void;
  canSend: boolean;
}) {
  const isCompact = useMediaQuery("(max-width: 900px)");
  const isMobile = useMediaQuery("(max-width: 600px)");
  const isShortHeight = useMediaQuery("(max-height: 620px)");

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Top bar ki search bhi chalti hai; page ki apni box mein likha ho to wo pehle
  const layoutSearch = useLayoutSearch();
  const rawQuery = search.trim() || layoutSearch.trim();

  // Search input ke liye thora delay taake har letter par extra API call na ho
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(rawQuery);
      setPage(1);
    }, 350);

    return () => clearTimeout(timer);
  }, [rawQuery]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setLoading(true);
        setError("");

        const params: NotificationQueryParams = {
          page,
          limit: PAGE_SIZE,
          sortBy: "createdAt",
          sortOrder: "DESC",
        };

        if (debouncedSearch) {
          params.title = debouncedSearch;
        }

        const res: any = await getNotifications(params);

        if (!cancelled) {
          setItems(pickList(res).map(toItem));
          setTotalPages(Math.max(1, res?.pagination?.totalPages ?? 1));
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
  }, [page, debouncedSearch]);

  const useFlexibleRows = Boolean(isMobile || isShortHeight);

  return (
    <>
      <Box
        bg={C.panel}
        style={{
          flex: 1,
          minHeight: 0,
          padding: isMobile
            ? "12px 12px 10px"
            : `clamp(16px, 2.8vh, 24px) ${isCompact ? 18 : 28}px 4px`,
          borderRadius: isMobile ? 16 : 20,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          boxSizing: "border-box",
          minWidth: 0,
        }}
      >
        {/* Title + search + send button (send button sirf admin ko) */}
        <Flex
          direction={isCompact ? "column" : "row"}
          align={isCompact ? "stretch" : "center"}
          justify="space-between"
          gap={isMobile ? 8 : 14}
          style={{ flexShrink: 0 }}
        >
          <Text
            fw={600}
            c={C.cream}
            style={{
              fontSize: isMobile ? "18px" : "clamp(20px, 3.2vh, 26px)",
              lineHeight: 1.2,
            }}
          >
            All Notifications
          </Text>

          <Flex
            direction={isMobile ? "column" : "row"}
            align={isMobile ? "stretch" : "center"}
            wrap="wrap"
            gap={isMobile ? 8 : 14}
          >
            <TextInput
              placeholder="Search"
              value={search}
              onChange={(e) => setSearch(e.currentTarget.value)}
              leftSection={<FaSearch size={13} color={C.cream} />}
              styles={getSearchInputStyles(
                Boolean(isCompact),
                Boolean(isMobile),
              )}
            />

            {canSend && (
              <UnstyledButton
                className="action"
                onClick={onSend}
                style={{
                  width: isMobile ? "100%" : 190,
                  height: isMobile ? 36 : 40,
                  borderRadius: 999,
                  background: C.brown,
                  color: C.white,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                <Text
                  size={isMobile ? "13px" : "15px"}
                  fw={600}
                  style={{ lineHeight: 1, whiteSpace: "nowrap" }}
                >
                  Send Notifications
                </Text>
              </UnstyledButton>
            )}
          </Flex>
        </Flex>

        {/* Bari screen par 7 barabar rows; choti screen/height par natural height taake overlap ya edge-cut na ho */}
        <Box
          className="hide-scrollbar"
          mt={10}
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: "auto",
            paddingBottom: 8,
            display: useFlexibleRows ? "flex" : "grid",
            flexDirection: useFlexibleRows ? "column" : undefined,
            gridTemplateRows: useFlexibleRows
              ? undefined
              : `repeat(${PAGE_SIZE}, minmax(clamp(58px, 9.2vh, 84px), 1fr))`,
          }}
        >
          {loading ? (
            <Flex justify="center" pt="xl" style={{ gridRow: "1 / -1" }}>
              <Loader color={C.cream} size="sm" />
            </Flex>
          ) : error ? (
            <Text
              ta="center"
              c="#FF6B6B"
              size="sm"
              pt="xl"
              style={{ gridRow: "1 / -1" }}
            >
              {error}
            </Text>
          ) : items.length === 0 ? (
            <Text
              ta="center"
              c={C.muted}
              size="sm"
              pt="xl"
              style={{ gridRow: "1 / -1" }}
            >
              No notifications found.
            </Text>
          ) : (
            items.map((item) => (
              <Box
                key={item.id}
                pt={useFlexibleRows ? 10 : 6}
                pb={useFlexibleRows ? 12 : 8}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                  flexShrink: useFlexibleRows ? 0 : undefined,
                  borderBottom: `1px solid ${C.border}`,
                  minWidth: 0,
                  overflow: "visible",
                }}
              >
                <Text
                  fw={700}
                  c={C.cream}
                  style={{
                    fontSize: isMobile ? "13px" : "clamp(13px, 2.1vh, 18px)",
                    lineHeight: 1.3,
                    wordBreak: "break-word",
                  }}
                >
                  {item.title}
                </Text>

                <Flex
                  direction={isMobile ? "column" : "row"}
                  align={isMobile ? "flex-start" : "center"}
                  justify="space-between"
                  gap={isMobile ? 6 : 16}
                  pr={isMobile ? 0 : 16}
                  style={{
                    marginTop: isMobile ? 5 : "clamp(4px, 0.9vh, 10px)",
                  }}
                >
                  <Text
                    c={C.muted}
                    style={{
                      fontSize: isMobile ? "12px" : "clamp(11px, 1.8vh, 15px)",
                      lineHeight: 1.35,
                      flex: 1,
                      minWidth: 0,
                      wordBreak: "break-word",
                    }}
                  >
                    {item.message}
                  </Text>

                  <Text
                    c={C.white}
                    style={{
                      fontSize: isMobile ? "11px" : "clamp(11px, 1.8vh, 15px)",
                      lineHeight: 1.3,
                      whiteSpace: "nowrap",
                      flexShrink: 0,
                    }}
                  >
                    {item.date}
                  </Text>
                </Flex>
              </Box>
            ))
          )}
        </Box>
      </Box>

      <Pagination page={page} totalPages={totalPages} onChange={setPage} />
    </>
  );
}

/* ================= SCREEN 2: Send Notification form (sirf admin) ================= */

function SendForm({
  onCancel,
  onSent,
}: {
  onCancel: () => void;
  onSent: (count: number | null) => void;
}) {
  const isMobile = useMediaQuery("(max-width: 600px)");

  const [recipient, setRecipient] = useState<string | null>(null);
  const [title, setTitle] = useState<string>("");
  const [message, setMessage] = useState<string>("");
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [sending, setSending] = useState<boolean>(false);
  const [sendError, setSendError] = useState<string>("");

  const missing = [
    !recipient && "recipients",
    title.trim() === "" && "title",
    message.trim() === "" && "message",
  ].filter(Boolean) as string[];

  const validationMessage = submitted ? requiredMessage(missing) : "";
  const errorText = validationMessage || sendError;

  const handleSend = async () => {
    setSubmitted(true);
    setSendError("");
    if (missing.length > 0) return;
    if (sending) return;

    try {
      setSending(true);
      const res = await sendNotification({
        recipientType: recipient as string,
        title: title.trim(),
        message: message.trim(),
      });
      onSent(
        typeof res?.recipientCount === "number" ? res.recipientCount : null,
      );
    } catch (err) {
      setSendError(
        err instanceof Error ? err.message : "Could not send notification",
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <Box
      bg={C.panel}
      className="hide-scrollbar"
      style={{
        flex: 1,
        minHeight: 0,
        padding: isMobile
          ? "16px 14px 18px"
          : "clamp(18px, 3.2vh, 32px) 30px clamp(16px, 2.8vh, 28px)",
        borderRadius: isMobile ? 16 : 20,
        display: "flex",
        flexDirection: "column",
        overflowY: "auto",
        boxSizing: "border-box",
        minWidth: 0,
      }}
    >
      <Text
        fw={700}
        c={C.cream}
        style={{
          fontSize: isMobile ? "19px" : "clamp(20px, 3.4vh, 28px)",
          lineHeight: 1.15,
        }}
      >
        Send Notification
      </Text>

      <Text c={C.cream} fw={600} style={labelStyle}>
        Recipients
      </Text>
      <Select
        aria-label="Recipients"
        placeholder="Authors"
        data={RECIPIENTS}
        value={recipient}
        onChange={setRecipient}
        withCheckIcon={false}
        allowDeselect={false}
        classNames={{ input: "np-input", option: "np-option" }}
        styles={{
          input: fieldInput(Boolean(isMobile)),
          section: { color: C.cream },
          dropdown: { background: C.bg, border: `1px solid ${C.border}` },
        }}
      />

      <Text c={C.cream} fw={600} style={labelStyle}>
        Title
      </Text>
      <TextInput
        aria-label="Title"
        placeholder="Title"
        value={title}
        onChange={(e) => setTitle(e.currentTarget.value)}
        classNames={{ input: "np-input" }}
        styles={{ input: fieldInput(Boolean(isMobile)) }}
      />

      <Text c={C.cream} fw={600} style={labelStyle}>
        Message
      </Text>
      <Textarea
        aria-label="Message"
        placeholder="Write message here..."
        value={message}
        onChange={(e) => setMessage(e.currentTarget.value)}
        resize="none"
        classNames={{ input: "np-input" }}
        styles={{
          input: {
            ...fieldInput(Boolean(isMobile)),
            height: "clamp(80px, 17vh, 150px)",
            padding: isMobile ? 14 : 20,
          },
        }}
      />

      {errorText && (
        <Text c="#FF6B6B" size="sm" mt={10} role="alert">
          {errorText}
        </Text>
      )}

      <Flex
        direction={isMobile ? "column" : "row"}
        gap={isMobile ? 12 : 20}
        style={{ marginTop: "auto", paddingTop: "clamp(14px, 2.4vh, 24px)" }}
      >
        <UnstyledButton
          className="action"
          onClick={handleSend}
          disabled={sending}
          style={{
            width: isMobile ? "100%" : 210,
            height: "clamp(38px, 5vh, 44px)",
            borderRadius: 8,
            background: C.brown,
            color: C.white,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            opacity: sending ? 0.6 : 1,
          }}
        >
          <Text
            size="15px"
            fw={500}
            style={{ lineHeight: 1, whiteSpace: "nowrap" }}
          >
            {sending ? "Sending..." : "Send Notifications"}
          </Text>
        </UnstyledButton>

        <UnstyledButton
          className="action"
          onClick={onCancel}
          style={{
            width: isMobile ? "100%" : 210,
            height: "clamp(38px, 5vh, 44px)",
            borderRadius: 8,
            background: C.bg,
            color: C.white,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text
            size="15px"
            fw={500}
            style={{ lineHeight: 1, whiteSpace: "nowrap" }}
          >
            Cancel
          </Text>
        </UnstyledButton>
      </Flex>
    </Box>
  );
}

/* ================= SCREEN 3: Success popup ================= */

function SentModal({
  opened,
  count,
  onOkay,
}: {
  opened: boolean;
  count: number | null;
  onOkay: () => void;
}) {
  const isMobile = useMediaQuery("(max-width: 600px)");

  return (
    <Modal
      opened={opened}
      onClose={onOkay}
      withCloseButton={false}
      centered
      padding={0}
      radius={16}
      overlayProps={{ color: "#000", backgroundOpacity: 0.6 }}
      styles={{
        content: {
          background: C.cream,
          width: 520,
          maxWidth: "92vw",
          flex: "0 0 auto",
        },
      }}
    >
      <Flex
        direction="column"
        align="center"
        style={{
          padding: isMobile ? "34px 18px 30px" : "48px 24px 44px",
        }}
      >
        <MdOutlineVerified color={C.brown} size={isMobile ? 58 : 72} />

        <Text
          c="#1A1A1A"
          ta="center"
          size={isMobile ? "17px" : "20px"}
          style={{ marginTop: isMobile ? 22 : 32, lineHeight: 1.3 }}
        >
          Notification has been sent successfully
        </Text>

        {count !== null && (
          <Text c="#51473B" ta="center" size="14px" mt={8}>
            Sent to {count} {count === 1 ? "user" : "users"}
          </Text>
        )}

        <UnstyledButton
          className="action"
          onClick={onOkay}
          style={{
            marginTop: isMobile ? 26 : 36,
            width: isMobile ? "100%" : 170,
            maxWidth: 220,
            height: 46,
            borderRadius: 6,
            background: C.brown,
            color: C.white,
            fontSize: 16,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 8px 14px rgba(140, 69, 31, 0.35)",
          }}
        >
          Okay
        </UnstyledButton>
      </Flex>
    </Modal>
  );
}

/* ================= MAIN: teeno screens yahan jurti hain ================= */

type View = "list" | "send";

export default function Notifications() {
  const [view, setView] = useState<View>("list");
  const [sentOpen, setSentOpen] = useState<boolean>(false);
  const [sentCount, setSentCount] = useState<number | null>(null);
  const [role, setRole] = useState<string | null>(null);

  useEffect(() => {
    getMyProfile()
      .then((res: any) => {
        const r = res?.data?.role ?? res?.role ?? "";
        setRole(String(r).toUpperCase());
      })
      .catch(() => setRole(""));
  }, []);

  const isAdmin = role === "ADMIN";

  const handleOkay = () => {
    setSentOpen(false);
    setView("list");
  };

  return (
    <ReaderLayout
      title={isAdmin ? "Notification Management" : "Notifications"}
      activePage="notifications"
    >
      <style>{`
        .hide-scrollbar { scrollbar-width: none; -ms-overflow-style: none; }
        .hide-scrollbar::-webkit-scrollbar { display: none; }
        .action:hover { opacity: .85; }
        .np-input::placeholder { color: #9A948D; opacity: 1; }
        .np-option { color: #F7E5D7 !important; }
        .np-option:hover,
        .np-option[data-combobox-selected="true"] { background: #45413D !important; }
      `}</style>

      {view === "send" && isAdmin ? (
        <SendForm
          onCancel={() => setView("list")}
          onSent={(count) => {
            setSentCount(count);
            setSentOpen(true);
          }}
        />
      ) : (
        <NotificationList canSend={isAdmin} onSend={() => setView("send")} />
      )}

      <SentModal opened={sentOpen} count={sentCount} onOkay={handleOkay} />
    </ReaderLayout>
  );
}
