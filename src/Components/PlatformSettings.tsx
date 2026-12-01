import { useState } from "react";
import type { CSSProperties } from "react";
import { Box, Flex, Text, TextInput, UnstyledButton } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { FaPen, FaCheck } from "react-icons/fa";

import ReaderLayout from "./ReaderLayout";

/**
- SIZING
- One "u" = 1 Figma pixel, scaled so the frame fits the screen height.
- Sidebar, header, logo, search and profile come from ReaderLayout.
 */
const u = (n: number): string => `calc(var(--u) * ${n})`;
const uMin = (n: number, min: number): string =>
  `max(${min}px, calc(var(--u) * ${n}))`;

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
  active: "#91451F",
  white: "#F7E5D7",
};

const fields: { key: string; label: string }[] = [
  { key: "name", label: "Platform Name" },
  { key: "email", label: "Support Email" },
  { key: "url", label: "Platform URL" },
  { key: "format", label: "Ebooks Format Allowed" },
];

export default function PlatformSettings() {
  const isStacked = useMediaQuery("(max-width: 900px)");
  const isMobile = useMediaQuery("(max-width: 600px)");

  const [editing, setEditing] = useState<boolean>(false);
  const [values, setValues] = useState<Record<string, string>>({
    name: "Storysign",
    email: "sign@gmail.com",
    url: "www.storysign.com",
    format: "PDF",
  });

  const setValue = (key: string, value: string) =>
    setValues((prev) => ({ ...prev, [key]: value }));

  const handleEditToggle = () => {
    // TODO: when editing is finished (check icon), save `values` with your API
    setEditing((prev) => !prev);
  };

  return (
    <ReaderLayout title="Platform Settings" activePage="settings">
      <style>{`
        @import url("https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800&display=swap");
        .action:hover { opacity: .85; }
      `}</style>

      <Box
        style={{
          ...rootVars,
          flex: 1,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
          fontFamily: '"Nunito", Arial, sans-serif',
          overflowY: isStacked ? "auto" : "visible",
          overflowX: "hidden",
          minWidth: 0,
        }}
      >
        {/* PANEL: desktop par Figma height (472u), choti screen par auto height taake clip na ho */}
        <Box
          bg={C.panel}
          style={{
            height: isStacked ? "auto" : u(472),
            flexShrink: 0,
            padding: isMobile
              ? "18px 14px 20px"
              : isStacked
                ? "24px 22px 26px"
                : `${u(40)} ${u(34)} 0 ${u(31)}`,
            borderRadius: isMobile ? 16 : u(18),
            overflow: isStacked ? "visible" : "hidden",
            boxSizing: "border-box",
            minWidth: 0,
          }}
        >
          {/* title + edit button */}
          <Flex
            align="center"
            justify="space-between"
            gap={12}
            style={{
              height: isStacked ? "auto" : u(36),
              minHeight: 36,
            }}
          >
            <Text
              c={C.cream}
              fw={600}
              style={{
                fontSize: isMobile ? "18px" : uMin(34, 17),
                lineHeight: 1.2,
                wordBreak: "break-word",
              }}
            >
              Configure platform settings
            </Text>

            <UnstyledButton
              aria-label={editing ? "Save settings" : "Edit settings"}
              className="action"
              onClick={handleEditToggle}
              style={{
                width: isMobile ? 36 : uMin(36, 32),
                height: isMobile ? 36 : uMin(36, 32),
                flexShrink: 0,
                borderRadius: "50%",
                background: C.active,
                color: C.cream,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {editing ? (
                <Ico icon={FaCheck} n={15} min={12} />
              ) : (
                <Ico icon={FaPen} n={15} min={12} />
              )}
            </UnstyledButton>
          </Flex>

          {/* 4 rows: desktop par label left + field right, mobile/tablet par stacked */}
          <Box
            style={{
              marginTop: isStacked ? 18 : u(26.5),
            }}
          >
            {fields.map((field, i) => (
              <Flex
                key={field.key}
                direction={isStacked ? "column" : "row"}
                align={isStacked ? "stretch" : "center"}
                justify="space-between"
                gap={isStacked ? 6 : 16}
                style={{
                  height: isStacked ? "auto" : u(59),
                  marginBottom:
                    i === fields.length - 1
                      ? 0
                      : isMobile
                        ? 14
                        : isStacked
                          ? 18
                          : u(26),
                  minWidth: 0,
                }}
              >
                <Text
                  c={C.white}
                  style={{
                    fontSize: isMobile ? "14px" : uMin(28, 14),
                    lineHeight: 1.25,
                    minWidth: 0,
                  }}
                >
                  {field.label}
                </Text>

                <TextInput
                  aria-label={field.label}
                  value={values[field.key]}
                  readOnly={!editing}
                  onChange={(e) => setValue(field.key, e.currentTarget.value)}
                  styles={{
                    root: {
                      width: isMobile
                        ? "100%"
                        : isStacked
                          ? "min(100%, 420px)"
                          : u(458),
                      maxWidth: "100%",
                      flexShrink: 0,
                    },
                    input: {
                      height: isMobile ? 42 : isStacked ? 46 : uMin(59, 38),
                      minHeight: 0,
                      background: C.bg,
                      border: editing
                        ? "1px solid #77716B"
                        : "1px solid transparent",
                      borderRadius: isMobile ? 6 : u(3),
                      color: C.white,
                      fontSize: isMobile ? "13px" : uMin(21, 12),
                      paddingLeft: isMobile ? 14 : uMin(23, 12),
                      paddingRight: isMobile ? 14 : uMin(23, 12),
                    },
                  }}
                />
              </Flex>
            ))}
          </Box>
        </Box>
      </Box>
    </ReaderLayout>
  );
}
