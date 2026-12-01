import { useState, useEffect, useRef } from "react";
import type { CSSProperties, ChangeEvent } from "react";
import {
  Box,
  Flex,
  Modal,
  Text,
  TextInput,
  UnstyledButton,
} from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { FaPen, FaCamera } from "react-icons/fa";
import { MdOutlineVerified } from "react-icons/md";

import ReaderLayout from "./ReaderLayout";
import { useAvatarSrc } from "./useAvatarSrc";
import { useNavigate } from "react-router-dom";
import {
  getMyProfile,
  updateMyProfile,
  updatePassword,
  updateMyAvatar,
  AVATAR_ALLOWED_TYPES,
  AVATAR_MAX_MB,
} from "../api";

/**
- SIZING
- One "u" = 1 Figma pixel, scaled so the frame fits the screen height.
- Sidebar, header, logo, search and profile (top-right) come from ReaderLayout.
 */
const u = (n: number): string => `calc(var(--u) * ${n})`;
const uMin = (n: number, min: number): string =>
  `max(${min}px, calc(var(--u) * ${n}))`;

const FONT = '"Nunito", Arial, sans-serif';

const rootVars = { "--u": "calc(100dvh / 1024)" } as CSSProperties;

/** Icon wrapper: size comes from the Box, icon fills it (avoids the style typing error) */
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
      width: uMin(n, min),
      height: uMin(n, min),
      display: "flex",
      flexShrink: 0,
      color,
    }}
  >
    <Icon size="100%" />
  </Box>
);

const C = {
  bg: "#303030",
  panel: "#211F1F",
  cream: "#FFE8B6",
  brown: "#8C451F",
  active: "#91451F",
  white: "#F7E5D7",
};

const circleImg = (size: string): CSSProperties => ({
  width: size,
  height: size,
  borderRadius: "50%",
  objectFit: "cover",
  flexShrink: 0,
});

const emptyForm: Record<string, string> = {
  fullName: "",
  email: "",
  oldPassword: "",
  newPassword: "",
  confirmPassword: "",
};

// "Admin Tester" -> "AT" (photo na ho to yeh dikhta hai)
const initialsOf = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

// "Ali Khan Raza" -> firstName "Ali", lastName "Khan Raza"
const splitName = (full: string) => {
  const [firstName = "", ...rest] = full.trim().split(/\s+/);
  return { firstName, lastName: rest.join(" ") };
};

export default function Profile() {
  const isStacked = useMediaQuery("(max-width: 900px)");
  const isMobile = useMediaQuery("(max-width: 600px)");

  const navigate = useNavigate();
  const [form, setForm] = useState<Record<string, string>>(emptyForm);
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [successOpen, setSuccessOpen] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");

  // profile photo upload
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<boolean>(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [avatarTick, setAvatarTick] = useState<number>(0);

  // name + email + photo shown at the top of the panel
  const [profileInfo, setProfileInfo] = useState<{
    name: string;
    email: string;
    avatar: string | null;
  }>({
    name: "",
    email: "",
    avatar: null,
  });

  // Photo token ke saath load hoti hai (avatarTick badle to dobara)
  const avatarSrc = useAvatarSrc(profileInfo.avatar, avatarTick);

  // Page khulte hi asli profile backend se laao
  useEffect(() => {
    getMyProfile()
      .then((res) => {
        // Backend ka jawab { message, data: {...} } ki shakal ma aata hai
        const p = res?.data ?? res?.user ?? res;
        const name = `${p?.firstName ?? ""} ${p?.lastName ?? ""}`.trim();
        const email = p?.email ?? "";
        setProfileInfo({
          name,
          email,
          avatar: p?.avatarUrl ?? null,
        });
        setAvatarTick((t) => t + 1);
        setForm((prev) => ({ ...prev, fullName: name, email }));
      })
      .catch((err) => setErrorMsg((err as Error).message));
  }, []);

  const setField = (key: string, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const changingPassword =
    form.oldPassword !== "" ||
    form.newPassword !== "" ||
    form.confirmPassword !== "";

  // true when this field is not valid. Passwords are optional: leave all three empty to keep the old one.
  const isInvalid = (key: string): boolean => {
    if (key === "fullName" || key === "email") return form[key].trim() === "";
    if (!changingPassword) return false;
    if (key === "confirmPassword")
      return (
        form.confirmPassword === "" || form.confirmPassword !== form.newPassword
      );
    return form[key] === "";
  };

  const hasError = (key: string): boolean => submitted && isInvalid(key);

  // SCREEN 1 -> SCREEN 2 (success popup)
  const handleUpdate = async () => {
    setSubmitted(true);
    setErrorMsg("");
    const keys = [
      "fullName",
      "email",
      "oldPassword",
      "newPassword",
      "confirmPassword",
    ];
    if (keys.some(isInvalid)) return;

    // Sirf wahi fields bhejo jo badli hain
    const newName = splitName(form.fullName);
    const oldName = splitName(profileInfo.name);
    const newEmail = form.email.trim();

    const changes: { firstName?: string; lastName?: string; email?: string } =
      {};
    if (newName.firstName !== oldName.firstName)
      changes.firstName = newName.firstName;
    if (newName.lastName !== oldName.lastName)
      changes.lastName = newName.lastName;
    if (newEmail !== profileInfo.email) changes.email = newEmail;

    const profileChanged = Object.keys(changes).length > 0;

    if (!profileChanged && !changingPassword) {
      setErrorMsg("No changes to update");
      return;
    }

    try {
      setLoading(true);

      if (profileChanged) {
        await updateMyProfile(changes);
        // Header (top-right) ko batao ke naam/email badal gaya
        window.dispatchEvent(new Event("profile-updated"));
      }

      if (changingPassword) {
        try {
          await updatePassword({
            currentPassword: form.oldPassword,
            newPassword: form.newPassword,
            confirmPassword: form.confirmPassword,
          });
        } catch (err) {
          // Profile save ho chuki hai, sirf password fail hua
          if (profileChanged) {
            setProfileInfo((prev) => ({
              ...prev,
              name: form.fullName.trim(),
              email: newEmail,
            }));
          }
          setErrorMsg(
            profileChanged
              ? `Profile updated, but password was not changed: ${(err as Error).message}`
              : (err as Error).message,
          );
          return;
        }
      }

      setSuccessOpen(true);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  // Camera icon -> file chuno -> foran upload -> nayi photo dikhao
  const handleAvatarPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = ""; // wahi file dobara chunni ho to bhi chale
    if (!file) return;

    setErrorMsg("");
    if (!AVATAR_ALLOWED_TYPES.includes(file.type)) {
      setErrorMsg("Please choose a JPG, PNG or WEBP image");
      return;
    }
    if (file.size > AVATAR_MAX_MB * 1024 * 1024) {
      setErrorMsg(`Image must be smaller than ${AVATAR_MAX_MB} MB`);
      return;
    }

    const localUrl = URL.createObjectURL(file);
    setPreview(localUrl); // upload hote hi foran nazar aaye
    try {
      setUploading(true);
      await updateMyAvatar(file);
      // Backend se asli (saved) photo ka link dobara lo
      const res = await getMyProfile();
      const p = res?.data ?? res?.user ?? res;
      setProfileInfo((prev) => ({
        ...prev,
        avatar: p?.avatarUrl ?? null,
      }));
      setAvatarTick((t) => t + 1); // naya URL wahi ho to bhi photo dobara load ho
      // Top-right ki photo bhi badal jaye
      window.dispatchEvent(new Event("profile-updated"));
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setPreview(null);
      URL.revokeObjectURL(localUrl);
      setUploading(false);
    }
  };

  const handleCancel = () => {
    setSubmitted(false);
    setErrorMsg("");
    setForm({
      ...emptyForm,
      fullName: profileInfo.name,
      email: profileInfo.email,
    });
  };

  // Okay on the popup:
  const handleOkay = () => {
    setSuccessOpen(false);
    setSubmitted(false);
    localStorage.removeItem("token");
    navigate("/", { replace: true });
  };

  const avatarSize = isMobile ? "72px" : isStacked ? "84px" : u(101);
  const badgeSize = isMobile ? "22px" : u(24);
  const editBtnSize = isMobile ? "34px" : u(38);
  const inputHeight = isMobile ? "42px" : isStacked ? "46px" : u(56);
  const btnHeight = isMobile ? "40px" : isStacked ? "44px" : u(49);

  return (
    <ReaderLayout title="Profile" activePage="profile">
      <style>{`
        @import url("https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800&display=swap");
        :root { --u: calc(100dvh / 1024); }
        .action:hover { opacity: .85; }
      `}</style>

      <Box
        style={{
          ...rootVars,
          flex: 1,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
          fontFamily: FONT,
          overflowY: isStacked ? "auto" : "visible",
          overflowX: "hidden",
          minWidth: 0,
        }}
      >
        {/* ================= SCREEN 1: PROFILE FORM ================= */}
        <Box
          bg={C.panel}
          style={{
            position: isStacked ? "static" : "relative",
            height: isStacked ? "auto" : u(637),
            flexShrink: 0,
            borderRadius: isMobile ? 16 : u(18),
            overflow: isStacked ? "visible" : "hidden",
            padding: isMobile
              ? "16px 14px 20px"
              : isStacked
                ? "24px 22px 28px"
                : 0,
            boxSizing: "border-box",
            minWidth: 0,
          }}
        >
          {/* Top bar: avatar + name/email + edit button */}
          <Flex
            align="center"
            justify="space-between"
            gap={12}
            style={
              isStacked
                ? undefined
                : {
                    position: "absolute",
                    top: u(40),
                    left: u(41),
                    right: u(42),
                  }
            }
          >
            <Flex
              align="center"
              gap={isMobile ? 12 : u(29)}
              style={{ minWidth: 0 }}
            >
              <Box
                style={{
                  position: "relative",
                  width: avatarSize,
                  height: avatarSize,
                  flexShrink: 0,
                }}
              >
                {preview || avatarSrc ? (
                  <img
                    src={preview || avatarSrc || ""}
                    alt={profileInfo.name}
                    style={{
                      ...circleImg("100%"),
                      opacity: uploading ? 0.6 : 1,
                    }}
                  />
                ) : (
                  <Box
                    style={{
                      ...circleImg("100%"),
                      background: C.active,
                      color: C.cream,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: isMobile ? "24px" : u(36),
                      fontWeight: 700,
                    }}
                  >
                    {initialsOf(profileInfo.name)}
                  </Box>
                )}

                <UnstyledButton
                  aria-label="Change photo"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  style={{
                    cursor: "pointer",
                    position: "absolute",
                    right: -2,
                    bottom: 2,
                    width: badgeSize,
                    height: badgeSize,
                    borderRadius: "50%",
                    background: C.active,
                    color: C.cream,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ico icon={FaCamera} n={11} min={8} />
                </UnstyledButton>

                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleAvatarPick}
                  style={{ display: "none" }}
                />
              </Box>

              <Box style={{ minWidth: 0 }}>
                <Text
                  c={C.white}
                  fw={600}
                  truncate
                  style={{
                    fontSize: isMobile ? "17px" : uMin(26, 14),
                    lineHeight: 1.2,
                  }}
                >
                  {profileInfo.name}
                </Text>
                <Text
                  c={C.white}
                  truncate
                  style={{
                    fontSize: isMobile ? "12px" : uMin(17, 11),
                    lineHeight: 1.3,
                    marginTop: isMobile ? 4 : u(8),
                  }}
                >
                  {profileInfo.email}
                </Text>
              </Box>
            </Flex>

            <UnstyledButton
              aria-label="Edit profile"
              className="action"
              style={{
                width: editBtnSize,
                height: editBtnSize,
                flexShrink: 0,
                borderRadius: "50%",
                background: C.active,
                color: C.cream,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ico icon={FaPen} n={15} min={10} />
            </UnstyledButton>
          </Flex>

          {/* row 1: Full Name | Email Address */}
          <Box
            style={
              isStacked
                ? {
                    marginTop: 22,
                    display: "grid",
                    gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
                    gap: isMobile ? 14 : 18,
                  }
                : {
                    position: "absolute",
                    top: u(183),
                    left: u(41),
                    right: u(55),
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: u(25),
                  }
            }
          >
            {[
              { key: "fullName", label: "Full Name", type: "text" },
              { key: "email", label: "Email Address", type: "email" },
            ].map((f) => (
              <Box key={f.key} style={{ minWidth: 0 }}>
                <Text
                  c={C.white}
                  style={{
                    fontSize: isMobile ? "13px" : uMin(17, 11),
                    lineHeight: 1.2,
                  }}
                >
                  {f.label}
                </Text>
                <TextInput
                  aria-label={f.label}
                  type={f.type}
                  value={form[f.key]}
                  onChange={(e) => setField(f.key, e.currentTarget.value)}
                  styles={{
                    root: { marginTop: isMobile ? 8 : u(17) },
                    input: {
                      height: inputHeight,
                      minHeight: 0,
                      background: C.bg,
                      border: hasError(f.key) ? "1px solid #E65A5A" : "none",
                      borderRadius: isMobile ? 6 : u(3),
                      color: "#FFFFFF",
                      fontSize: isMobile ? "13px" : uMin(17, 12),
                      paddingLeft: isMobile ? 14 : u(20),
                      paddingRight: isMobile ? 14 : u(20),
                    },
                  }}
                />
              </Box>
            ))}
          </Box>

          {/* Change Password heading */}
          <Text
            c={C.white}
            fw={700}
            style={
              isStacked
                ? {
                    marginTop: isMobile ? 22 : 24,
                    fontSize: isMobile ? "16px" : uMin(21, 13),
                    lineHeight: 1.2,
                  }
                : {
                    position: "absolute",
                    top: u(302),
                    left: u(41),
                    fontSize: uMin(21, 12),
                    lineHeight: 1,
                  }
            }
          >
            Change Password
          </Text>

          {/* row 2: Old | New | Confirm password */}
          <Box
            style={
              isStacked
                ? {
                    marginTop: 14,
                    display: "grid",
                    gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)",
                    gap: isMobile ? 14 : 18,
                  }
                : {
                    position: "absolute",
                    top: u(351),
                    left: u(41),
                    right: u(55),
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr 1fr",
                    gap: u(24),
                  }
            }
          >
            {[
              { key: "oldPassword", label: "Old Password" },
              { key: "newPassword", label: "New Password" },
              { key: "confirmPassword", label: "Confirm Password" },
            ].map((f) => (
              <Box key={f.key} style={{ minWidth: 0 }}>
                <Text
                  c={C.white}
                  style={{
                    fontSize: isMobile ? "13px" : uMin(17, 11),
                    lineHeight: 1.2,
                  }}
                >
                  {f.label}
                </Text>
                <TextInput
                  aria-label={f.label}
                  type="password"
                  value={form[f.key]}
                  onChange={(e) => setField(f.key, e.currentTarget.value)}
                  styles={{
                    root: { marginTop: isMobile ? 8 : u(17) },
                    input: {
                      height: inputHeight,
                      minHeight: 0,
                      background: C.bg,
                      border: hasError(f.key) ? "1px solid #E65A5A" : "none",
                      borderRadius: isMobile ? 6 : u(3),
                      color: "#FFFFFF",
                      fontSize: isMobile ? "13px" : uMin(17, 12),
                      paddingLeft: isMobile ? 14 : u(20),
                      paddingRight: isMobile ? 14 : u(20),
                    },
                  }}
                />
              </Box>
            ))}
          </Box>

          {/* buttons */}
          <Flex
            direction={isMobile ? "column" : "row"}
            style={
              isStacked
                ? {
                    marginTop: isMobile ? 22 : 28,
                    gap: isMobile ? 12 : 18,
                  }
                : {
                    position: "absolute",
                    top: u(516),
                    left: u(41),
                    gap: u(23),
                  }
            }
          >
            <UnstyledButton
              className="action"
              onClick={handleUpdate}
              disabled={loading}
              style={{
                width: isMobile ? "100%" : isStacked ? 210 : u(252),
                height: btnHeight,
                borderRadius: isMobile ? 8 : u(9),
                background: C.brown,
                color: C.white,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                opacity: loading ? 0.6 : 1,
                flexShrink: 0,
              }}
            >
              <Text
                style={{
                  fontSize: isMobile ? "14px" : uMin(18, 12),
                  lineHeight: 1,
                  fontWeight: 500,
                  whiteSpace: "nowrap",
                }}
              >
                {loading ? "Updating..." : "Update Profile"}
              </Text>
            </UnstyledButton>

            <UnstyledButton
              className="action"
              onClick={handleCancel}
              style={{
                width: isMobile ? "100%" : isStacked ? 210 : u(252),
                height: btnHeight,
                borderRadius: isMobile ? 8 : u(9),
                background: C.bg,
                color: C.white,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Text
                style={{
                  fontSize: isMobile ? "14px" : uMin(18, 12),
                  lineHeight: 1,
                  fontWeight: 500,
                  whiteSpace: "nowrap",
                }}
              >
                Cancel
              </Text>
            </UnstyledButton>
          </Flex>

          {/* backend error message */}
          {errorMsg && (
            <Text
              c="red.4"
              style={
                isStacked
                  ? {
                      marginTop: 12,
                      fontSize: isMobile ? "12px" : uMin(15, 11),
                      wordBreak: "break-word",
                    }
                  : {
                      position: "absolute",
                      top: u(580),
                      left: u(41),
                      right: u(55),
                      fontSize: uMin(15, 11),
                    }
              }
            >
              {errorMsg}
            </Text>
          )}
        </Box>
      </Box>

      {/* ================= SCREEN 2: SUCCESS POPUP ================= */}
      <Modal
        opened={successOpen}
        onClose={handleOkay}
        withCloseButton={false}
        centered
        padding={0}
        radius={0}
        overlayProps={{ color: "#000", backgroundOpacity: 0.6 }}
        styles={{
          content: {
            background: C.cream,
            width: u(690),
            maxWidth: "92vw",
            minWidth: 290,
            flex: "0 0 auto",
            minHeight: isStacked ? "auto" : u(515),
            borderRadius: isMobile ? 14 : u(16),
            fontFamily: FONT,
          },
        }}
      >
        <Flex
          direction="column"
          align="center"
          style={
            isStacked
              ? { padding: isMobile ? "28px 18px 26px" : "40px 24px 36px" }
              : { height: u(515), paddingTop: u(91) }
          }
        >
          <Ico icon={MdOutlineVerified} n={75} min={42} color={C.brown} />

          <Text
            c="#1A1A1A"
            ta="center"
            style={{
              marginTop: isMobile ? 20 : u(48),
              fontFamily: FONT,
              fontSize: isMobile ? "16px" : uMin(28, 15),
              fontWeight: 400,
              lineHeight: 1.5,
            }}
          >
            Your Profile has been
            <br />
            updated successfully
          </Text>

          <UnstyledButton
            className="action"
            onClick={handleOkay}
            style={{
              marginTop: isMobile ? 24 : u(66),
              width: isMobile ? "100%" : isStacked ? 180 : u(199),
              maxWidth: 220,
              height: isMobile ? 44 : isStacked ? 48 : u(60),
              borderRadius: u(6),
              background: C.brown,
              color: C.white,
              fontFamily: FONT,
              fontSize: isMobile ? "15px" : uMin(22, 13),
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
    </ReaderLayout>
  );
}
