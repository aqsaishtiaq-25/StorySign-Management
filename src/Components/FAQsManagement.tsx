import { useState, useEffect, useCallback } from "react";
import {
  Box,
  Flex,
  Text,
  Group,
  Stack,
  TextInput,
  Textarea,
  Button,
  ActionIcon,
  Overlay,
  UnstyledButton,
} from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";

import { MdSearch } from "react-icons/md";
import { FaTrashAlt, FaPen } from "react-icons/fa";
import { HiOutlineBadgeCheck } from "react-icons/hi";

import ReaderLayout from "./ReaderLayout";
import Pagination from "./Pagination"; // path apne folder ke hisaab se theek kar lein
import {
  getFaqs,
  createFaq,
  updateFaq,
  deleteFaq as deleteFaqApi,
  getMyProfile,
} from "../api";
import type { ApiFaq } from "../api";

const cream = "#FFE8B6";
const brown = "#81401F";
const dark = "#211E1E";
const inputBg = "#343131";
const popupBg = "#FFEBBC";

interface FAQ {
  id: string;
  question: string;
  answer: string;
  sortOrder: number;
}

const toFaq = (f: ApiFaq): FAQ => ({
  id: f.id,
  question: f.question,
  answer: f.answer,
  sortOrder: f.sortOrder ?? 0,
});

export default function FAQsManagement() {
  const isCompact = useMediaQuery("(max-width: 900px)");
  const isMobile = useMediaQuery("(max-width: 600px)");

  // sirf admin ko add / edit / delete dikhna chahiye
  const [isAdmin, setIsAdmin] = useState(false);

  const [view, setView] = useState<"list" | "form">("list");
  const [showSuccess, setShowSuccess] = useState(false);

  const [faqs, setFaqs] = useState<FAQ[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [showError, setShowError] = useState(false);

  const isEditing = editingId !== null;
  const pageSize = 6;

  // ---------- Role check (admin hai ya nahi) ----------
  useEffect(() => {
    let cancelled = false;

    getMyProfile()
      .then((res) => {
        if (cancelled) return;
        const user = res?.data ?? res;
        setIsAdmin(String(user?.role ?? "").toUpperCase() === "ADMIN");
      })
      .catch(() => {
        if (!cancelled) setIsAdmin(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);
  // ----------------------------------------------------

  // Search input ke liye thora delay taake har letter par extra API call na ho
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 350);

    return () => clearTimeout(timer);
  }, [search]);

  // ---------- Backend se list lana ----------
  const loadFaqs = useCallback(
    async (
      targetPage = page,
      targetSearch = debouncedSearch,
      isCancelled: () => boolean = () => false,
    ) => {
      try {
        setLoading(true);
        const params: {
          page: number;
          limit: number;
          search?: string;
          order?: "ASC" | "DESC";
        } = {
          page: targetPage,
          limit: pageSize,
          order: "DESC",
        };

        if (targetSearch) {
          params.search = targetSearch;
        }

        const res: any = await (getFaqs as any)(params);
        if (isCancelled()) return;

        // list "data" mein ho sakti hai, ya seedha array ho
        const raw = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res)
            ? res
            : null;

        if (!raw) {
          throw new Error("Could not load the FAQs list.");
        }

        const list: ApiFaq[] = raw;
        setFaqs(list.map(toFaq));
        setTotalPages(Math.max(1, res?.pagination?.totalPages ?? 1));
        setErrorMsg("");
      } catch (err) {
        if (isCancelled()) return;
        setErrorMsg((err as Error).message);
      } finally {
        if (!isCancelled()) setLoading(false);
      }
    },
    [page, debouncedSearch, pageSize],
  );

  useEffect(() => {
    let cancelled = false;
    loadFaqs(page, debouncedSearch, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [page, debouncedSearch, loadFaqs]);
  // ------------------------------------------

  const currentPage = Math.max(1, Math.min(page, totalPages));
  const visibleFAQs = faqs;

  const resetForm = () => {
    setEditingId(null);
    setQuestion("");
    setAnswer("");
    setShowError(false);
  };

  const openAddForm = () => {
    if (!isAdmin) return;
    resetForm();
    setErrorMsg("");
    setView("form");
  };

  const openEditForm = (faq: FAQ) => {
    if (!isAdmin) return;
    setEditingId(faq.id);
    setQuestion(faq.question);
    setAnswer(faq.answer);
    setShowError(false);
    setErrorMsg("");
    setView("form");
  };

  const handleCancel = () => {
    resetForm();
    setErrorMsg("");
    setView("list");
  };

  const handleDelete = async (id: string) => {
    if (!isAdmin) return;
    try {
      setErrorMsg("");
      await deleteFaqApi(id);
      await loadFaqs(currentPage, debouncedSearch);
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleSubmit = async () => {
    if (!isAdmin) return;

    const cleanQuestion = question.trim();
    const cleanAnswer = answer.trim();

    if (!cleanQuestion || !cleanAnswer) {
      setShowError(true);
      return;
    }

    try {
      setSaving(true);
      setShowError(false);
      setErrorMsg("");

      if (editingId) {
        await updateFaq(editingId, {
          question: cleanQuestion,
          answer: cleanAnswer,
        });
      } else {
        // nayi FAQ list ke aakhir mein: sab se bade sortOrder ke baad
        const nextOrder =
          faqs.length > 0 ? Math.max(...faqs.map((f) => f.sortOrder)) + 1 : 1;

        await createFaq({
          question: cleanQuestion,
          answer: cleanAnswer,
          sortOrder: nextOrder,
          isPublished: true,
        });
      }

      await loadFaqs(currentPage, debouncedSearch);
      setShowSuccess(true);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleOkay = () => {
    setShowSuccess(false);
    resetForm();
    setSearch("");
    setDebouncedSearch("");
    setPage(1);
    setView("list");
  };

  const iconBtnStyles = {
    root: {
      border: "1px solid rgba(255,232,182,0.8)",
      color: cream,
      backgroundColor: "transparent",
    },
  };

  const inputStyles = {
    input: {
      height: "36px",
      minHeight: "36px",
      backgroundColor: inputBg,
      border: "none",
      borderRadius: "6px",
      color: "#FFFFFF",
      fontSize: "12px",
      paddingLeft: "16px",
    },
  };

  return (
    <ReaderLayout
      title={view === "list" ? "FAQs Management" : "FAQs"}
      activePage="faqs"
    >
      {view === "list" && (
        <>
          <Box
            style={{
              backgroundColor: dark,
              borderRadius: isMobile ? 16 : 20,
              flex: 1,
              minHeight: 0,
              padding: isMobile ? 12 : 20,
              boxSizing: "border-box",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
              minWidth: 0,
            }}
          >
            <Flex
              direction={isCompact ? "column" : "row"}
              justify="space-between"
              align={isCompact ? "stretch" : "center"}
              gap={isMobile ? 10 : 12}
              mb={isMobile ? 10 : 8}
              style={{ flexShrink: 0 }}
            >
              <Text size={isMobile ? "19px" : "22px"} fw={700} c={cream}>
                All FAQs
              </Text>

              <Group
                gap={isMobile ? 8 : 14}
                wrap={isMobile ? "wrap" : "nowrap"}
                style={{ width: isCompact ? "100%" : "auto" }}
              >
                <TextInput
                  placeholder="Search"
                  value={search}
                  onChange={(event) => setSearch(event.currentTarget.value)}
                  leftSection={<MdSearch size={17} color="#E0E0E0" />}
                  styles={{
                    root: {
                      flex: isMobile ? "1 1 100%" : undefined,
                      width: isMobile ? "100%" : isCompact ? 190 : 220,
                    },
                    input: {
                      width: "100%",
                      height: "34px",
                      minHeight: "34px",
                      backgroundColor: "#383838",
                      border: "none",
                      borderRadius: "20px",
                      color: "#FFFFFF",
                      fontSize: "12px",
                      paddingLeft: "36px",
                    },
                  }}
                />

                {isAdmin && (
                  <UnstyledButton
                    onClick={openAddForm}
                    style={{
                      width: isMobile ? "100%" : undefined,
                      height: "34px",
                      padding: "0 22px",
                      backgroundColor: brown,
                      borderRadius: "20px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >
                    <Text size="12px" fw={500} c={cream}>
                      Add Question
                    </Text>
                  </UnstyledButton>
                )}
              </Group>
            </Flex>

            {errorMsg && (
              <Text c="red.4" size="xs" mb={8} style={{ flexShrink: 0 }}>
                {errorMsg}
              </Text>
            )}

            <Stack
              gap={0}
              style={{
                flex: 1,
                minHeight: 0,
                overflowY: "auto",
                scrollbarWidth: "none",
              }}
            >
              {visibleFAQs.map((faq, index) => (
                <Box
                  key={faq.id}
                  style={{
                    position: "relative",
                    padding: isMobile
                      ? "12px 0"
                      : isAdmin
                        ? "10px 110px 12px 0"
                        : "10px 0 12px 0",
                    borderBottom: "1px solid rgba(255,255,255,0.14)",
                    boxSizing: "border-box",
                    flexShrink: 0,
                    minWidth: 0,
                  }}
                >
                  <Flex
                    direction={isMobile ? "column" : "row"}
                    align={isMobile ? "flex-start" : "center"}
                    justify="space-between"
                    gap={isMobile ? 8 : 12}
                    style={{ marginBottom: 6 }}
                  >
                    <Text
                      fw={600}
                      c={cream}
                      style={{
                        fontSize: isMobile ? 15 : 17,
                        lineHeight: 1.35,
                        wordBreak: "break-word",
                        flex: 1,
                        minWidth: 0,
                      }}
                    >
                      {(currentPage - 1) * pageSize + index + 1}. {faq.question}
                    </Text>

                    {isAdmin && isMobile && (
                      <Group gap={8} wrap="nowrap">
                        <ActionIcon
                          variant="transparent"
                          radius="xl"
                          size={26}
                          aria-label="Delete FAQ"
                          onClick={() => handleDelete(faq.id)}
                          styles={iconBtnStyles}
                        >
                          <FaTrashAlt size={10} />
                        </ActionIcon>

                        <ActionIcon
                          variant="transparent"
                          radius="xl"
                          size={26}
                          aria-label="Edit FAQ"
                          onClick={() => openEditForm(faq)}
                          styles={iconBtnStyles}
                        >
                          <FaPen size={10} />
                        </ActionIcon>
                      </Group>
                    )}
                  </Flex>

                  <Text
                    c="#C9C5BE"
                    style={{
                      fontSize: 12,
                      lineHeight: 1.6,
                      whiteSpace: "pre-line",
                      overflowWrap: "anywhere",
                    }}
                  >
                    {faq.answer}
                  </Text>

                  {isAdmin && !isMobile && (
                    <Group
                      gap={8}
                      wrap="nowrap"
                      style={{ position: "absolute", top: 10, right: 0 }}
                    >
                      <ActionIcon
                        variant="transparent"
                        radius="xl"
                        size={26}
                        aria-label="Delete FAQ"
                        onClick={() => handleDelete(faq.id)}
                        styles={iconBtnStyles}
                      >
                        <FaTrashAlt size={10} />
                      </ActionIcon>

                      <ActionIcon
                        variant="transparent"
                        radius="xl"
                        size={26}
                        aria-label="Edit FAQ"
                        onClick={() => openEditForm(faq)}
                        styles={iconBtnStyles}
                      >
                        <FaPen size={10} />
                      </ActionIcon>
                    </Group>
                  )}
                </Box>
              ))}

              {loading && (
                <Text ta="center" c="#B8B4B0" size="sm" py="xl">
                  Loading FAQs...
                </Text>
              )}

              {!loading && visibleFAQs.length === 0 && (
                <Text ta="center" c="#B8B4B0" size="sm" py="xl">
                  No FAQs found.
                </Text>
              )}
            </Stack>
          </Box>

          <Pagination
            page={currentPage}
            totalPages={totalPages}
            onChange={setPage}
          />
        </>
      )}

      {view === "form" && isAdmin && (
        <Box
          style={{
            width: "100%",
            backgroundColor: dark,
            borderRadius: isMobile ? 16 : 20,
            padding: isMobile ? "16px 14px 20px" : "22px 20px 26px 20px",
            boxSizing: "border-box",
            overflowY: "auto",
            minWidth: 0,
          }}
        >
          <Text size={isMobile ? "18px" : "20px"} fw={700} c={cream} mb={16}>
            Frequently Asked Questions
          </Text>

          <Text size={isMobile ? "14px" : "15px"} c={cream} mb={10}>
            Question Title
          </Text>

          <TextInput
            placeholder="Title"
            value={question}
            onChange={(event) => setQuestion(event.currentTarget.value)}
            styles={inputStyles}
            mb={18}
          />

          <Text size={isMobile ? "14px" : "15px"} c={cream} mb={10}>
            Answer
          </Text>

          <Textarea
            placeholder="Write answer here..."
            value={answer}
            onChange={(event) => setAnswer(event.currentTarget.value)}
            styles={{
              input: {
                height: "135px",
                minHeight: "135px",
                backgroundColor: inputBg,
                border: "none",
                borderRadius: "6px",
                color: "#FFFFFF",
                fontSize: "12px",
                padding: "12px 16px",
                resize: "none",
              },
            }}
          />

          {showError && (
            <Text size="12px" c="#FF6B6B" mt={12}>
              Please enter Question Title and Answer
            </Text>
          )}

          {errorMsg && (
            <Text size="12px" c="#FF6B6B" mt={12}>
              {errorMsg}
            </Text>
          )}

          <Group
            gap={isMobile ? 12 : 16}
            mt={isMobile ? 24 : showError || errorMsg ? 36 : 60}
            align="center"
            style={{ flexDirection: isMobile ? "column" : "row" }}
          >
            <Button
              w={isMobile ? "100%" : 180}
              h={36}
              radius={6}
              color="#81401F"
              c="#FFE8B6"
              fw={500}
              onClick={handleSubmit}
              loading={saving}
              styles={{ root: { fontSize: "13px" } }}
            >
              {isEditing ? "Update FAQ" : "Add FAQ"}
            </Button>

            <Button
              w={isMobile ? "100%" : 180}
              h={36}
              radius={6}
              color="#2B2B2B"
              c="#E0E0E0"
              fw={400}
              onClick={handleCancel}
              styles={{ root: { fontSize: "13px" } }}
            >
              Cancel
            </Button>
          </Group>
        </Box>
      )}

      {showSuccess && (
        <Box
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            padding: "20px",
          }}
        >
          <Overlay
            color="#000000"
            backgroundOpacity={0.55}
            blur={2}
            zIndex={0}
          />

          <Box
            style={{
              position: "relative",
              zIndex: 1,
              width: "400px",
              maxWidth: "100%",
              minHeight: "250px",
              padding: isMobile ? "26px 18px" : "32px 28px",
              boxSizing: "border-box",
              backgroundColor: popupBg,
              borderRadius: "16px",
              boxShadow: "0 12px 40px rgba(0,0,0,0.4)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              alignItems: "center",
              textAlign: "center",
            }}
          >
            <HiOutlineBadgeCheck size={46} color={brown} />

            <Text
              size={isMobile ? "15px" : "16px"}
              fw={500}
              c="#3A2A20"
              mb={26}
            >
              {isEditing
                ? "FAQs has been updated successfully"
                : "FAQs has been added successfully"}
            </Text>

            <Button
              w={isMobile ? "100%" : 110}
              maw={200}
              h={34}
              radius={6}
              color="#81401F"
              c="#FFEBBC"
              fw={600}
              onClick={handleOkay}
              styles={{ root: { fontSize: "13px" } }}
            >
              Okay
            </Button>
          </Box>
        </Box>
      )}
    </ReaderLayout>
  );
}
