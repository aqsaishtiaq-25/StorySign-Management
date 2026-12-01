import { useEffect, useState } from "react";
import GlobalLoader from "./GlobalLoader";
import {
  Box,
  Flex,
  Text,
  UnstyledButton,
  Group,
  TextInput,
  Avatar,
} from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { useNavigate } from "react-router-dom";

import {
  MdDashboard,
  MdSearch,
  MdOutlineFeedback,
  MdPrivacyTip,
} from "react-icons/md";

import {
  FaUser,
  FaUserCheck,
  FaBook,
  FaRegListAlt,
  FaBriefcaseMedical,
  FaBell,
  FaCog,
  FaQuestionCircle,
  FaUserCircle,
} from "react-icons/fa";

import { BiLogOut, BiDollarCircle, BiLineChart } from "react-icons/bi";

import logo from "../assets/logo.png";
import { getMyProfile, registerDeviceToken } from "../api";
import { SearchContext } from "./SearchContext.ts";
import { useAvatarSrc } from "./useAvatarSrc";
import { getDeviceToken, onForegroundNotification } from "../firebase";

interface ReaderLayoutProps {
  children: any;
  title: string;
  activePage?:
    | "dashboard"
    | "reader"
    | "author"
    | "ebooks"
    | "requests"
    | "subscription"
    | "autograph"
    | "notifications"
    | "analytics"
    | "queries"
    | "settings"
    | "privacy"
    | "faqs"
    | "profile";
}

const initialsOf = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

export default function ReaderLayout({
  children,
  title,
  activePage = "reader",
}: ReaderLayoutProps) {
  const navigate = useNavigate();
  const isCompactSidebar = useMediaQuery("(max-width: 768px)");

  const [searchText, setSearchText] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchText.trim()), 400);
    return () => clearTimeout(t);
  }, [searchText]);

  const [me, setMe] = useState<{
    name: string;
    email: string;
    avatar: string | null;
  }>({ name: "", email: "", avatar: null });

  const [avatarTick, setAvatarTick] = useState(0);
  const headerAvatarSrc = useAvatarSrc(me.avatar, avatarTick);

  useEffect(() => {
    let cancelled = false;

    const loadMe = () => {
      if (!localStorage.getItem("token")) return;
      getMyProfile()
        .then((data) => {
          if (cancelled) return;
          const p = data?.user ?? data?.data ?? data;
          const name = `${p?.firstName ?? ""} ${p?.lastName ?? ""}`.trim();
          setMe({
            name,
            email: p?.email ?? "",
            avatar: p?.avatarUrl ?? null,
          });
          setAvatarTick((t) => t + 1);
        })
        .catch(() => {});
    };

    loadMe();

    window.addEventListener("profile-updated", loadMe);
    return () => {
      cancelled = true;
      window.removeEventListener("profile-updated", loadMe);
    };
  }, []);

  useEffect(() => {
    if (!localStorage.getItem("token")) return;

    let active = true;

    async function setupPush() {
      try {
        const token = await getDeviceToken();
        if (!active || !token) return;

        const lastSent = sessionStorage.getItem("storysign_fcm_token");
        if (lastSent === token) return;

        await registerDeviceToken(token);
        sessionStorage.setItem("storysign_fcm_token", token);
      } catch (err) {
        console.warn("Device token registration skipped:", err);
      }
    }

    setupPush();

    const unsubscribe = onForegroundNotification((payload) => {
      const notifTitle = payload?.notification?.title || "StorySign";
      const notifBody = payload?.notification?.body || "";
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification(notifTitle, { body: notifBody, icon: logo });
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const outerBg = "#343131";
  const accentCardBg = "#FFE8B6";
  const titleColor = "#6A4335";

  const navIcons: any[] = [
    FaUser,
    FaUserCheck,
    FaBook,
    FaRegListAlt,
    FaBriefcaseMedical,
    BiDollarCircle,
    FaBell,
    BiLineChart,
    MdOutlineFeedback,
    FaCog,
    MdPrivacyTip,
    FaQuestionCircle,
    FaUserCircle,
  ];

  const navRoutes: (string | null)[] = [
    "/readers",
    "/author-management",
    "/ebooks",
    "/requests",
    "/subscription-plans",
    "/autograph",
    "/notification",
    "/reports-analytics",
    "/query-management",
    "/platform-settings",
    "/privacy-policy",
    "/faqs",
    "/profile",
  ];

  const isDashboard = activePage === "dashboard";

  const activeIndex = isDashboard
    ? -1
    : activePage === "reader"
      ? 0
      : activePage === "author"
        ? 1
        : activePage === "ebooks"
          ? 2
          : activePage === "requests"
            ? 3
            : activePage === "subscription"
              ? 4
              : activePage === "autograph"
                ? 5
                : activePage === "notifications"
                  ? 6
                  : activePage === "queries"
                    ? 8
                    : activePage === "settings"
                      ? 9
                      : activePage === "privacy"
                        ? 10
                        : activePage === "faqs"
                          ? 11
                          : activePage === "profile"
                            ? 12
                            : 7;

  const activeLabel =
    activePage === "dashboard"
      ? "Dashboard"
      : activePage === "reader"
        ? "Reader"
        : activePage === "author"
          ? "Author"
          : activePage === "ebooks"
            ? "Ebooks"
            : activePage === "requests"
              ? "Requests"
              : activePage === "subscription"
                ? "Subscription"
                : activePage === "autograph"
                  ? "Autograph Fee"
                  : activePage === "notifications"
                    ? "Notifications"
                    : activePage === "queries"
                      ? "Queries"
                      : activePage === "settings"
                        ? "Settings"
                        : activePage === "privacy"
                          ? "Privacy Policy"
                          : activePage === "faqs"
                            ? "FAQs"
                            : activePage === "profile"
                              ? "Profile"
                              : "Analytics";

  const goTo = (path: string | null) => {
    if (path) navigate(path);
  };

  const handleLogout = () => {
    sessionStorage.removeItem("storysign_fcm_token");
    localStorage.removeItem("token");
    navigate("/", { replace: true });
  };

  const activeBlock = (Icon: any) => (
    <Flex direction="column" align="center" gap={3}>
      <Box
        p={isCompactSidebar ? 7 : 9}
        style={{
          backgroundColor: accentCardBg,
          borderRadius: "50%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <Icon size={isCompactSidebar ? 15 : 18} color={titleColor} />
      </Box>

      <Box
        px={isCompactSidebar ? 6 : "md"}
        py={2}
        style={{
          backgroundColor: titleColor,
          borderRadius: "12px",
          maxWidth: isCompactSidebar ? 64 : "none",
          overflow: "hidden",
          flexShrink: 0,
        }}
      >
        <Text
          size={isCompactSidebar ? "8px" : "10px"}
          fw={600}
          c={accentCardBg}
          truncate
          style={{ whiteSpace: "nowrap" }}
        >
          {activeLabel}
        </Text>
      </Box>
    </Flex>
  );

  return (
    <>
      <GlobalLoader />
      <Flex
        h="100dvh"
        w="100%"
        bg={outerBg}
        c="white"
        style={{
          overflow: "hidden",
          fontFamily: "sans-serif",
          maxWidth: "100vw",
        }}
      >
        {/* Sidebar */}
        <Box
          w={isCompactSidebar ? 72 : 180}
          py="sm"
          px={isCompactSidebar ? 4 : "xs"}
          style={{
            backgroundColor: outerBg,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            height: "100%",
            flexShrink: 0,
            overflow: "hidden",
          }}
        >
          <img
            src={logo}
            alt="StorySign"
            style={{
              width: isCompactSidebar ? "42px" : "64px",
              height: "auto",
              marginBottom: "8px",
              flexShrink: 0,
            }}
          />

          <Box
            style={{
              flex: 1,
              minHeight: 0,
              width: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "space-between",
              gap: isCompactSidebar ? "10px" : "14px",
              overflowY: "auto",
              scrollbarWidth: "none",
              paddingTop: "4px",
              paddingBottom: "8px",
            }}
          >
            {isDashboard ? (
              activeBlock(MdDashboard)
            ) : (
              <UnstyledButton
                onClick={() => goTo("/dashboard")}
                style={{ display: "flex", flexShrink: 0 }}
              >
                <MdDashboard
                  size={isCompactSidebar ? 16 : 20}
                  color={accentCardBg}
                />
              </UnstyledButton>
            )}

            {navIcons.map((Icon, idx) => {
              if (idx === activeIndex) {
                return (
                  <UnstyledButton
                    key={idx}
                    onClick={() => goTo(navRoutes[idx])}
                    style={{ display: "flex", flexShrink: 0 }}
                  >
                    {activeBlock(Icon)}
                  </UnstyledButton>
                );
              }

              return (
                <UnstyledButton
                  key={idx}
                  onClick={() => goTo(navRoutes[idx])}
                  style={{
                    display: "flex",
                    flexShrink: 0,
                    cursor: navRoutes[idx] ? "pointer" : "default",
                  }}
                >
                  <Icon
                    size={isCompactSidebar ? 15 : 17}
                    color={accentCardBg}
                    style={{ opacity: 0.9 }}
                  />
                </UnstyledButton>
              );
            })}
          </Box>

          <Box pt="xs" style={{ flexShrink: 0 }}>
            <UnstyledButton onClick={handleLogout}>
              <Group gap={isCompactSidebar ? 3 : 6} wrap="nowrap">
                <BiLogOut
                  size={isCompactSidebar ? 15 : 18}
                  color={accentCardBg}
                />
                <Text
                  size={isCompactSidebar ? "9px" : "xs"}
                  fw={600}
                  c={accentCardBg}
                  style={{ whiteSpace: "nowrap" }}
                >
                  Log Out
                </Text>
              </Group>
            </UnstyledButton>
          </Box>
        </Box>

        {/* Main Content Area */}
        <Box
          style={{
            flex: 1,
            minWidth: 0,
            backgroundColor: outerBg,
            padding: isCompactSidebar ? "12px 10px" : "16px 24px 16px 24px",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            overflowY: "auto",
            overflowX: "hidden",
            boxSizing: "border-box",
          }}
        >
          <Flex align="center" justify="space-between" gap={12} mb="md">
            <Text size="22px" fw={600} c={accentCardBg}>
              {title}
            </Text>

            <Group gap={28} align="center" wrap="wrap">
              <TextInput
                placeholder="Search"
                value={searchText}
                onChange={(e) => setSearchText(e.currentTarget.value)}
                leftSection={<MdSearch size={18} color="#A0A0A0" />}
                styles={{
                  input: {
                    width: "240px",
                    maxWidth: "100%",
                    height: "36px",
                    backgroundColor: "transparent",
                    border: "1px solid rgba(255, 255, 255, 0.25)",
                    borderRadius: "20px",
                    color: "#FFFFFF",
                    paddingLeft: "36px",
                    fontSize: "13px",
                  },
                }}
              />

              <UnstyledButton
                onClick={() => navigate("/profile")}
                style={{ cursor: "pointer" }}
              >
                <Group gap="xs" align="center" style={{ width: 170 }}>
                  <Avatar
                    src={headerAvatarSrc}
                    size={36}
                    radius="xl"
                    styles={{
                      placeholder: {
                        backgroundColor: "#FFE8B6",
                        color: "#6A4335",
                        fontWeight: 700,
                      },
                    }}
                  >
                    {initialsOf(me.name)}
                  </Avatar>

                  <Box style={{ minWidth: 0 }}>
                    <Text
                      size="12px"
                      fw={500}
                      c="#FFFFFF"
                      truncate
                      style={{ lineHeight: 1.2 }}
                    >
                      {me.name}
                    </Text>

                    <Text
                      size="10px"
                      c="#8C8C8C"
                      truncate
                      style={{ lineHeight: 1.2 }}
                    >
                      {me.email}
                    </Text>
                  </Box>
                </Group>
              </UnstyledButton>
            </Group>
          </Flex>

          <Box
            style={{
              flex: 1,
              minHeight: 0,
              display: "flex",
              flexDirection: "column",
            }}
          >
            <SearchContext.Provider value={debouncedSearch}>
              {children}
            </SearchContext.Provider>
          </Box>
        </Box>
      </Flex>
    </>
  );
}
