import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, ChevronDown, Circle, Copy, MoreVertical, Plus, Square, Trash2 } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { hasPermission } from "@/lib/rbac";
import { useAuthStore } from "@/state/auth";
import { getErrorMessage } from "@/services/errors";
import { getEmployeeForUser, listEmployees, type Employee } from "@/services/employees";
import {
  createEvaluation,
  createPeriod,
  createTemplate,
  deleteEvaluation,
  deletePeriod,
  deleteTemplate,
  listEvaluationScores,
  listEvaluations,
  listPeriods,
  listTemplates,
  listTemplateCriteria,
  replaceTemplateCriteria,
  updatePeriod,
  updateEvaluation,
  updateTemplate,
  upsertEvaluationScores,
  type Evaluation,
  type EvaluationPeriod,
  type EvaluationScore,
  type EvaluationTemplate,
  type EvaluationTemplateCriterion,
} from "@/services/evaluation";

const periodSchema = z
  .object({
    name: z.string().min(2),
    starts_at: z.string().min(1),
    ends_at: z.string().min(1),
    status: z.enum(["PLANNED", "ACTIVE", "CLOSED"]),
  })
  .refine((v) => v.ends_at >= v.starts_at, {
    message: "End date must be on/after start date",
    path: ["ends_at"],
  });

const templateSchema = z.object({
  name: z.string().min(2),
  description: z.string().optional().or(z.literal("")),
  rating_scale: z.enum(["FIVE_POINT", "TEN_POINT", "CUSTOM"]),
});

type CriterionDraft = Pick<EvaluationTemplateCriterion, "name"> & {
  local_id: string;
  description: string;
  kpi_code: string;
  question_type: EvaluationTemplateCriterion["question_type"];
  options: any;
};

const evaluationSchema = z.object({
  template_id: z.string().uuid(),
  employee_id: z.string().uuid(),
});

export function EvaluationsPage() {
  const permissions = useAuthStore((s) => s.permissions);
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  const navigate = useNavigate();

  const canManagePeriods = hasPermission(permissions, "eval.periods.manage");
  const canManageTemplates = hasPermission(permissions, "eval.templates.manage");
  const canManageAssignments = hasPermission(permissions, "eval.assignments.manage");
  const canReadEmployees = hasPermission(permissions, "employees.read");

  const [loading, setLoading] = useState(true);
  const [periods, setPeriods] = useState<EvaluationPeriod[]>([]);
  const [templates, setTemplates] = useState<EvaluationTemplate[]>([]);
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [myEmployee, setMyEmployee] = useState<Employee | null>(null);

  const [periodEditing, setPeriodEditing] = useState<EvaluationPeriod | null>(null);
  const [templateEditing, setTemplateEditing] = useState<EvaluationTemplate | null>(null);
  const [templateCreateOpen, setTemplateCreateOpen] = useState(false);
  const [templateCriteriaLoading, setTemplateCriteriaLoading] = useState(false);
  const [templateCriteria, setTemplateCriteria] = useState<CriterionDraft[]>([]);
  const [evaluationCreateOpen, setEvaluationCreateOpen] = useState(false);
  const [evaluationTemplateMode, setEvaluationTemplateMode] = useState<"select" | "create">("select");
  const [evaluationTemplateCriteriaLoading, setEvaluationTemplateCriteriaLoading] = useState(false);
  const [evaluationTemplateCriteria, setEvaluationTemplateCriteria] = useState<CriterionDraft[]>([]);
  const [evaluationViewing, setEvaluationViewing] = useState<Evaluation | null>(null);
  const [evaluationViewOpen, setEvaluationViewOpen] = useState(false);
  const [evaluationViewLoading, setEvaluationViewLoading] = useState(false);
  const [evaluationViewCriteria, setEvaluationViewCriteria] = useState<EvaluationTemplateCriterion[]>([]);
  const [evaluationViewScores, setEvaluationViewScores] = useState<EvaluationScore[]>([]);
  const [evaluationDraft, setEvaluationDraft] = useState<
    Record<string, { score: number | null; comment: string }>
  >({});
  const [confirm, setConfirm] = useState<
    | null
    | { kind: "period"; id: string; name: string }
    | { kind: "template"; id: string; name: string }
    | { kind: "evaluation"; id: string; name: string }
  >(null);

  function standardCriteriaPreset(): CriterionDraft[] {
    return [
      {
        local_id: crypto.randomUUID(),
        name: "Job Knowledge & Skills",
        description: "Understands role responsibilities and applies required skills effectively.",
        kpi_code: "",
        question_type: "LINEAR_SCALE",
        options: { min: 1, max: 5, minLabel: "", maxLabel: "" },
      },
      {
        local_id: crypto.randomUUID(),
        name: "Quality of Work",
        description: "Accuracy, attention to detail, and overall quality of deliverables.",
        kpi_code: "",
        question_type: "LINEAR_SCALE",
        options: { min: 1, max: 5, minLabel: "", maxLabel: "" },
      },
      {
        local_id: crypto.randomUUID(),
        name: "Productivity & Ownership",
        description: "Meets deadlines, manages workload, and takes accountability for results.",
        kpi_code: "",
        question_type: "LINEAR_SCALE",
        options: { min: 1, max: 5, minLabel: "", maxLabel: "" },
      },
      {
        local_id: crypto.randomUUID(),
        name: "Communication",
        description: "Communicates clearly, listens actively, and shares updates proactively.",
        kpi_code: "",
        question_type: "LINEAR_SCALE",
        options: { min: 1, max: 5, minLabel: "", maxLabel: "" },
      },
      {
        local_id: crypto.randomUUID(),
        name: "Teamwork & Collaboration",
        description: "Works well with others, supports peers, and contributes to team success.",
        kpi_code: "",
        question_type: "LINEAR_SCALE",
        options: { min: 1, max: 5, minLabel: "", maxLabel: "" },
      },
      {
        local_id: crypto.randomUUID(),
        name: "Initiative & Problem Solving",
        description: "Identifies issues, proposes solutions, and improves processes.",
        kpi_code: "",
        question_type: "LINEAR_SCALE",
        options: { min: 1, max: 5, minLabel: "", maxLabel: "" },
      },
      {
        local_id: crypto.randomUUID(),
        name: "Reliability & Professionalism",
        description: "Attendance, punctuality, ethics, and consistency in performance.",
        kpi_code: "",
        question_type: "LINEAR_SCALE",
        options: { min: 1, max: 5, minLabel: "", maxLabel: "" },
      },
    ];
  }

  const periodForm = useForm<z.infer<typeof periodSchema>>({
    resolver: zodResolver(periodSchema),
    defaultValues: { name: "", starts_at: "", ends_at: "", status: "PLANNED" },
  });

  const templateForm = useForm<z.infer<typeof templateSchema>>({
    resolver: zodResolver(templateSchema),
    defaultValues: { name: "", description: "", rating_scale: "FIVE_POINT" },
    mode: "onChange",
    reValidateMode: "onChange",
  });

  const evaluationForm = useForm<z.infer<typeof evaluationSchema>>({
    resolver: zodResolver(evaluationSchema),
    defaultValues: { template_id: "", employee_id: "" },
    mode: "onChange",
    reValidateMode: "onChange",
  });

  const evaluationTemplateForm = useForm<z.infer<typeof templateSchema>>({
    resolver: zodResolver(templateSchema),
    defaultValues: { name: "", description: "", rating_scale: "FIVE_POINT" },
    mode: "onChange",
    reValidateMode: "onChange",
  });

  function cleanTemplateCriteriaDraft(criteriaDraft: CriterionDraft[]) {
    const normalizeOptions = (c: CriterionDraft) => {
      const raw: any = c.options;
      if (c.question_type === "MULTIPLE_CHOICE" || c.question_type === "CHECKBOXES" || c.question_type === "DROPDOWN") {
        const opts = Array.isArray(raw) ? raw.map(String) : [];
        return opts.map((o) => o.trim()).filter((o) => o.length > 0);
      }
      if (c.question_type === "MULTIPLE_CHOICE_GRID" || c.question_type === "CHECKBOX_GRID") {
        const rows = Array.isArray(raw?.rows) ? (raw.rows as any[]).map((v: any) => String(v)) : [];
        const cols = Array.isArray(raw?.cols) ? (raw.cols as any[]).map((v: any) => String(v)) : [];
        return {
          rows: rows.map((r) => r.trim()).filter(Boolean),
          cols: cols.map((r) => r.trim()).filter(Boolean),
        };
      }
      if (c.question_type === "LINEAR_SCALE" || c.question_type === "SCALE") {
        const min = Number(raw?.min ?? 1);
        const max = Number(raw?.max ?? 5);
        return {
          min,
          max,
          minLabel: String(raw?.minLabel ?? ""),
          maxLabel: String(raw?.maxLabel ?? ""),
        };
      }
      if (c.question_type === "RATING") {
        const max = Number(raw?.max ?? 5);
        return { max };
      }
      if (c.question_type === "FILE_UPLOAD") {
        return {
          maxFiles: Number(raw?.maxFiles ?? 1),
          maxSizeMB: Number(raw?.maxSizeMB ?? 10),
          accept: String(raw?.accept ?? ""),
        };
      }
      if (c.question_type === "SHORT_ANSWER" || c.question_type === "PARAGRAPH") {
        return { placeholder: String(raw?.placeholder ?? "") };
      }
      return {};
    };

    const cleaned = criteriaDraft
      .map((c) => ({
        name: c.name.trim(),
        description: c.description.trim() || null,
        kpi_code: c.kpi_code.trim() || null,
        question_type: c.question_type,
        options: normalizeOptions(c),
      }))
      .filter((c) => c.name.length > 0);

    if (cleaned.length === 0) throw new Error("Add at least one criterion.");

    for (const c of cleaned) {
      const opts: any = c.options;
      if (c.question_type === "MULTIPLE_CHOICE" || c.question_type === "CHECKBOXES" || c.question_type === "DROPDOWN") {
        if (!Array.isArray(opts) || opts.length < 2) {
          throw new Error("Multiple choice / checkboxes / dropdown questions need at least 2 options.");
        }
      }
      if (c.question_type === "MULTIPLE_CHOICE_GRID" || c.question_type === "CHECKBOX_GRID") {
        if (!opts?.rows?.length || !opts?.cols?.length) {
          throw new Error("Grid questions need at least 1 row and 1 column.");
        }
      }
      if (c.question_type === "LINEAR_SCALE" || c.question_type === "SCALE") {
        if (!Number.isFinite(opts?.min) || !Number.isFinite(opts?.max) || opts.min >= opts.max) {
          throw new Error("Linear scale needs a valid min and max (min < max).");
        }
      }
      if (c.question_type === "RATING") {
        if (!Number.isFinite(opts?.max) || opts.max < 2) {
          throw new Error("Rating max must be at least 2.");
        }
      }
      if (c.question_type === "FILE_UPLOAD") {
        if (!Number.isFinite(opts?.maxFiles) || opts.maxFiles < 1) {
          throw new Error("File upload max files must be at least 1.");
        }
        if (!Number.isFinite(opts?.maxSizeMB) || opts.maxSizeMB <= 0) {
          throw new Error("File upload max size must be greater than 0.");
        }
      }
    }

    return cleaned;
  }

  const periodName = useMemo(() => new Map(periods.map((p) => [p.id, p.name])), [periods]);
  const templateName = useMemo(
    () => new Map(templates.map((t) => [t.id, t.name])),
    [templates],
  );
  const employeeName = useMemo(
    () => new Map(employees.map((e) => [e.id, e.full_name])),
    [employees],
  );

  async function refresh() {
    try {
      setLoading(true);
      const [p, t, e, emps] = await Promise.all([
        listPeriods(),
        listTemplates(),
        listEvaluations(),
        canReadEmployees ? listEmployees() : Promise.resolve([] as Employee[]),
      ]);
      setPeriods(p);
      setTemplates(t);
      setEvaluations(e);
      setEmployees(emps);

      if (user?.id) {
        try {
          const me = await getEmployeeForUser(user.id);
          setMyEmployee(me);
        } catch {
          setMyEmployee(null);
        }
      } else {
        setMyEmployee(null);
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function openEvaluation(ev: Evaluation) {
    try {
      setEvaluationViewOpen(true);
      setEvaluationViewing(ev);
      setEvaluationViewLoading(true);

      const [criteriaRows, scoreRows] = await Promise.all([
        listTemplateCriteria(ev.template_id),
        listEvaluationScores(ev.id),
      ]);

      setEvaluationViewCriteria(criteriaRows);
      setEvaluationViewScores(scoreRows);

      const myId = myEmployee?.id ?? null;
      const mine = myId ? scoreRows.filter((s) => s.scorer_employee_id === myId) : [];
      const draft: Record<string, { score: number | null; comment: string }> = {};
      for (const c of criteriaRows) {
        const existing = mine.find((s) => s.criterion_id === c.id);
        draft[c.id] = {
          score: typeof existing?.score === "number" ? existing!.score : null,
          comment: existing?.comment ?? "",
        };
      }
      setEvaluationDraft(draft);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setEvaluationViewLoading(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const id = params.get("open");
    if (!id) return;
    const ev = evaluations.find((x) => x.id === id);
    if (!ev) return;
    if (evaluationViewing?.id === ev.id && evaluationViewOpen) return;
    void openEvaluation(ev);
  }, [location.search, evaluations]);

  function evaluationShareUrl(ev: Evaluation) {
    const url = new URL(window.location.href);
    url.pathname = "/app/evaluations";
    url.search = new URLSearchParams({ open: ev.id }).toString();
    url.hash = "";
    return url.toString();
  }

  async function shareEvaluation(ev: Evaluation) {
    const url = evaluationShareUrl(ev);
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Share link copied");
    } catch {
      // ignore clipboard failures (e.g., insecure context)
    }
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function setDraft(criterion_id: string, patch: Partial<{ score: number | null; comment: string }>) {
    setEvaluationDraft((prev) => ({
      ...prev,
      [criterion_id]: { score: prev[criterion_id]?.score ?? null, comment: prev[criterion_id]?.comment ?? "", ...patch },
    }));
  }

  function isNumericQuestion(t: EvaluationTemplateCriterion["question_type"]) {
    return t === "SCALE" || t === "LINEAR_SCALE" || t === "RATING";
  }

  async function submitMyResponses() {
    if (!evaluationViewing) return;
    if (!myEmployee?.id) {
      toast.error("Your user is not linked to an employee record.");
      return;
    }
    try {
      setEvaluationViewLoading(true);
      const numericCriteria = evaluationViewCriteria.filter((c) => isNumericQuestion(c.question_type));
      const scoresPayload = evaluationViewCriteria.map((c) => {
        const d = evaluationDraft[c.id] ?? { score: null, comment: "" };
        const score = isNumericQuestion(c.question_type) ? Number(d.score) : 0;
        return {
          criterion_id: c.id,
          score: Number.isFinite(score) ? score : 0,
          comment: (d.comment ?? "").trim() || null,
        };
      });

      for (const c of numericCriteria) {
        const v = evaluationDraft[c.id]?.score;
        if (!Number.isFinite(Number(v))) {
          toast.error(`Please enter a score for: ${c.name}`);
          return;
        }
      }

      await upsertEvaluationScores({
        evaluation_id: evaluationViewing.id,
        scorer_employee_id: myEmployee.id,
        scores: scoresPayload,
      });

      const numericScores = numericCriteria
        .map((c) => Number(evaluationDraft[c.id]?.score))
        .filter((n) => Number.isFinite(n));
      const total =
        numericScores.length > 0
          ? numericScores.reduce((sum, n) => sum + n, 0) / numericScores.length
          : null;

      await updateEvaluation(evaluationViewing.id, { status: "SUBMITTED", total_score: total });
      setEvaluationViewing((prev) =>
        prev ? { ...prev, status: "SUBMITTED", total_score: total } : prev,
      );

      const updatedScores = await listEvaluationScores(evaluationViewing.id);
      setEvaluationViewScores(updatedScores);
      toast.success("Responses submitted");
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setEvaluationViewLoading(false);
    }
  }

  async function loadCriteriaIntoDraft(template_id: string) {
    try {
      setTemplateCriteriaLoading(true);
      const rows = await listTemplateCriteria(template_id);
      setTemplateCriteria(
        rows.map((c) => ({
          local_id: crypto.randomUUID(),
          name: c.name,
          description: c.description ?? "",
          kpi_code: c.kpi_code ?? "",
          question_type: c.question_type ?? "SCALE",
          options: c.options ?? null,
        })),
      );
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setTemplateCriteriaLoading(false);
    }
  }

  async function submitPeriod(values: z.infer<typeof periodSchema>) {
    try {
      if (periodEditing) {
        await updatePeriod(periodEditing.id, values);
        toast.success("Period updated");
      } else {
        await createPeriod(values);
        toast.success("Period created");
      }
      setPeriodEditing(null);
      periodForm.reset({ name: "", starts_at: "", ends_at: "", status: "PLANNED" });
      await refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  async function submitTemplate(values: z.infer<typeof templateSchema>) {
    try {
      const cleanedCriteria = cleanTemplateCriteriaDraft(templateCriteria);

      const input = {
        name: values.name.trim(),
        description: values.description?.trim() || undefined,
        rating_scale: values.rating_scale,
      } as const;
      if (templateEditing) {
        const updated = await updateTemplate(templateEditing.id, {
          name: input.name,
          description: input.description ?? null,
          rating_scale: input.rating_scale,
        });
        try {
          await replaceTemplateCriteria(
            updated.id,
            cleanedCriteria.map((c) => ({ ...c, weight: 0 })),
          );
          toast.success("Template updated");
        } catch (err) {
          toast.error(`Template updated, but saving questions failed: ${getErrorMessage(err)}`);
        }
      } else {
        const created = await createTemplate(input);
        try {
          await replaceTemplateCriteria(
            created.id,
            cleanedCriteria.map((c) => ({ ...c, weight: 0 })),
          );
          toast.success("Template created");
        } catch (err) {
          toast.error(`Template created, but saving questions failed: ${getErrorMessage(err)}`);
        } finally {
          setTemplateCreateOpen(false);
        }
      }
      setTemplateEditing(null);
      templateForm.reset({ name: "", description: "", rating_scale: "FIVE_POINT" });
      setTemplateCriteria([]);
      await refresh();
    } catch (err) {
      toast.error(`Failed to save template: ${getErrorMessage(err)}`);
    }
  }

  async function submitEvaluationTemplate(values: z.infer<typeof templateSchema>) {
    try {
      const cleanedCriteria = cleanTemplateCriteriaDraft(evaluationTemplateCriteria);
      const input = {
        name: values.name.trim(),
        description: values.description?.trim() || undefined,
        rating_scale: values.rating_scale,
      } as const;

      setEvaluationTemplateCriteriaLoading(true);
      const created = await createTemplate(input);
      await replaceTemplateCriteria(
        created.id,
        cleanedCriteria.map((c) => ({ ...c, weight: 0 })),
      );

      toast.success("Template created");
      setEvaluationTemplateMode("select");
      evaluationTemplateForm.reset({ name: "", description: "", rating_scale: "FIVE_POINT" });
      setEvaluationTemplateCriteria([]);

      evaluationForm.setValue("template_id", created.id, { shouldValidate: true });
      await refresh();
    } catch (err) {
      toast.error(`Failed to create template: ${getErrorMessage(err)}`);
    } finally {
      setEvaluationTemplateCriteriaLoading(false);
    }
  }

  async function submitEvaluation(values: z.infer<typeof evaluationSchema>) {
    const activePeriodId =
      periods.find((p) => p.status === "ACTIVE")?.id ?? (periods[0]?.id ? periods[0].id : "");
    if (!activePeriodId) {
      toast.error("No evaluation period found. Create one in Supabase first.");
      return;
    }
    if (!values.template_id) {
      toast.error("Please select a template.");
      return;
    }
    if (!values.employee_id) {
      toast.error("Please select an employee.");
      return;
    }
    try {
      const ev = await createEvaluation({
        period_id: activePeriodId,
        template_id: values.template_id,
        employee_id: values.employee_id,
      });
      toast.success("Evaluation ready");
      evaluationForm.reset({ template_id: "", employee_id: "" });
      await refresh();
      await openEvaluation(ev);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Evaluations</h1>
          <p className="text-sm text-muted-foreground">
            Templates, assignments, and evaluation records.
          </p>
        </div>
        <Button variant="outline" onClick={() => void refresh()}>
          Refresh
        </Button>
      </div>

      <Tabs defaultValue="templates">
        <TabsList>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="evaluations">Evaluations</TabsTrigger>
        </TabsList>

        <TabsContent value="_periods_hidden" className="space-y-3">
          <div className="flex items-center justify-end">
            {canManagePeriods ? (
              <Dialog>
                <DialogTrigger asChild>
                  <Button>Create period</Button>
                </DialogTrigger>
                <DialogContent className="max-w-xl">
                  <DialogHeader>
                    <DialogTitle>Create evaluation period</DialogTitle>
                  </DialogHeader>
                  <PeriodForm form={periodForm} onSubmit={submitPeriod} submitLabel="Create" />
                </DialogContent>
              </Dialog>
            ) : null}
          </div>

          <Dialog
            open={canManagePeriods ? Boolean(periodEditing) : false}
            onOpenChange={(open) => {
              if (!open) {
                setPeriodEditing(null);
                periodForm.reset();
              }
            }}
          >
            <DialogContent className="max-w-xl">
              <DialogHeader>
                <DialogTitle>Edit evaluation period</DialogTitle>
              </DialogHeader>
              <PeriodForm form={periodForm} onSubmit={submitPeriod} submitLabel="Save" />
            </DialogContent>
          </Dialog>

          <div className="rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Dates</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-[200px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                      Loading…
                    </TableCell>
                  </TableRow>
                ) : periods.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                      No periods yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  periods.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">{p.name}</TableCell>
                      <TableCell>
                        {p.starts_at} → {p.ends_at}
                      </TableCell>
                      <TableCell>{p.status}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!canManagePeriods}
                            onClick={() => {
                              setPeriodEditing(p);
                              periodForm.reset({
                                name: p.name,
                                starts_at: p.starts_at,
                                ends_at: p.ends_at,
                                status: p.status,
                              });
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={!canManagePeriods}
                            onClick={() => setConfirm({ kind: "period", id: p.id, name: p.name })}
                          >
                            Delete
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="templates" className="space-y-3">
          <div className="flex items-center justify-end">
            {canManageTemplates ? (
              <Dialog
                open={templateCreateOpen}
                onOpenChange={(open) => {
                  setTemplateCreateOpen(open);
                  if (open) {
                    templateForm.reset({ name: "", description: "", rating_scale: "FIVE_POINT" });
                    setTemplateCriteria(standardCriteriaPreset());
                  } else {
                    setTemplateCriteria([]);
                  }
                }}
              >
                <DialogTrigger asChild>
                  <Button>Create template</Button>
                </DialogTrigger>
                <DialogContent className="left-auto right-0 top-0 h-dvh w-full max-w-none translate-x-0 translate-y-0 overflow-y-auto rounded-none border-l sm:w-[640px]">
                  <DialogHeader>
                    <DialogTitle>Create evaluation template</DialogTitle>
                  </DialogHeader>
                  <TemplateForm
                    form={templateForm}
                    criteria={templateCriteria}
                    criteriaLoading={templateCriteriaLoading}
                    onChangeCriteria={setTemplateCriteria}
                    onLoadStandard={() => setTemplateCriteria(standardCriteriaPreset())}
                    onSubmit={submitTemplate}
                    submitLabel="Save"
                  />
                </DialogContent>
              </Dialog>
            ) : null}
          </div>

          <Dialog
            open={canManageTemplates ? Boolean(templateEditing) : false}
            onOpenChange={(open) => {
              if (!open) {
                setTemplateEditing(null);
                templateForm.reset();
                setTemplateCriteria([]);
              }
            }}
          >
            <DialogContent className="left-auto right-0 top-0 h-dvh w-full max-w-none translate-x-0 translate-y-0 overflow-y-auto rounded-none border-l sm:w-[640px]">
              <DialogHeader>
                <DialogTitle>Edit evaluation template</DialogTitle>
              </DialogHeader>
              <TemplateForm
                form={templateForm}
                criteria={templateCriteria}
                criteriaLoading={templateCriteriaLoading}
                onChangeCriteria={setTemplateCriteria}
                onLoadStandard={() => setTemplateCriteria(standardCriteriaPreset())}
                onSubmit={submitTemplate}
                submitLabel="Save"
              />
            </DialogContent>
          </Dialog>

          <div className="rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead className="hidden md:table-cell">Scale</TableHead>
                  <TableHead className="hidden lg:table-cell">Criteria</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="w-[200px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                      Loading…
                    </TableCell>
                  </TableRow>
                ) : templates.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                      No templates yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  templates.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="font-medium">{t.name}</TableCell>
                      <TableCell className="hidden md:table-cell">{t.rating_scale}</TableCell>
                      <TableCell className="hidden lg:table-cell">
                        {typeof t.criteria_count === "number" ? t.criteria_count : "â€”"}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {t.description ?? "—"}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!canManageTemplates}
                            onClick={() => {
                              setTemplateEditing(t);
                              templateForm.reset({
                                name: t.name,
                                description: t.description ?? "",
                                rating_scale: t.rating_scale,
                              });
                              void loadCriteriaIntoDraft(t.id);
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={!canManageTemplates}
                            onClick={() => setConfirm({ kind: "template", id: t.id, name: t.name })}
                          >
                            Delete
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="evaluations" className="space-y-3">
	          <div className="flex items-center justify-end">
	            {canManageAssignments ? (
	              <Dialog
	                open={evaluationCreateOpen}
	                onOpenChange={(open) => {
	                  setEvaluationCreateOpen(open);
	                  if (open) {
	                    setEvaluationTemplateMode("select");
	                    evaluationForm.reset({ template_id: "", employee_id: "" });
	                    evaluationTemplateForm.reset({ name: "", description: "", rating_scale: "FIVE_POINT" });
	                    setEvaluationTemplateCriteria([]);
	                  }
	                }}
	              >
	                <DialogTrigger asChild>
	                  <Button>Create evaluation</Button>
	                </DialogTrigger>
                <DialogContent className="left-auto right-0 top-0 h-dvh w-full max-w-none translate-x-0 translate-y-0 overflow-y-auto rounded-none border-l sm:w-[560px]">
                  <DialogHeader>
                    <DialogTitle>Create evaluation</DialogTitle>
                  </DialogHeader>
		                  <EvaluationForm
		                    form={evaluationForm}
		                    templateMode={evaluationTemplateMode}
		                    onChangeTemplateMode={(next) => {
		                      setEvaluationTemplateMode(next);
		                      if (next === "create") {
		                        evaluationTemplateForm.reset({
		                          name: "",
		                          description: "",
		                          rating_scale: "FIVE_POINT",
		                        });
		                        setEvaluationTemplateCriteria(standardCriteriaPreset());
		                      }
		                    }}
		                    createTemplateForm={evaluationTemplateForm}
		                    createTemplateCriteria={evaluationTemplateCriteria}
		                    createTemplateCriteriaLoading={evaluationTemplateCriteriaLoading}
		                    onChangeCreateTemplateCriteria={setEvaluationTemplateCriteria}
		                    onLoadStandardCriteria={() => setEvaluationTemplateCriteria(standardCriteriaPreset())}
		                    onSubmitCreateTemplate={submitEvaluationTemplate}
		                    templates={templates}
		                    employees={employees}
		                    onSubmit={submitEvaluation}
		                  />
	                </DialogContent>
	              </Dialog>
	            ) : null}
	          </div>

          <div className="rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead className="hidden md:table-cell">Period</TableHead>
                  <TableHead className="hidden md:table-cell">Template</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden lg:table-cell">Score</TableHead>
                  <TableHead className="w-[200px]">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                      Loading…
                    </TableCell>
                  </TableRow>
                ) : evaluations.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                      No evaluations yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  evaluations.map((ev) => (
                    <TableRow key={ev.id}>
                      <TableCell className="font-medium">
                        {employeeName.get(ev.employee_id) ?? ev.employee_id}
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        {periodName.get(ev.period_id) ?? ev.period_id}
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        {templateName.get(ev.template_id) ?? ev.template_id}
                      </TableCell>
                      <TableCell>{ev.status}</TableCell>
                      <TableCell className="hidden lg:table-cell">
                        {ev.total_score ?? "—"}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button size="sm" variant="outline" aria-label="Evaluation actions">
                                <MoreVertical />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => void openEvaluation(ev)}>
                                View rating
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => void shareEvaluation(ev)}>
                                Share link
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive"
                                disabled={!canManageAssignments}
                                onClick={() =>
                                  setConfirm({
                                    kind: "evaluation",
                                    id: ev.id,
                                    name: employeeName.get(ev.employee_id) ?? "evaluation",
                                  })
                                }
                              >
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog
        open={evaluationViewOpen}
        onOpenChange={(open) => {
          setEvaluationViewOpen(open);
          if (!open) {
            setEvaluationViewing(null);
            setEvaluationViewCriteria([]);
            setEvaluationViewScores([]);
            setEvaluationDraft({});
            const url = new URL(window.location.href);
            const params = new URLSearchParams(url.search);
            params.delete("open");
            url.search = params.toString();
            navigate(url.pathname + url.search, { replace: true });
          }
        }}
      >
        <DialogContent className="left-auto right-0 top-0 h-dvh w-full max-w-none translate-x-0 translate-y-0 overflow-y-auto rounded-none border-l sm:w-[720px]">
          <DialogHeader>
            <DialogTitle>
              Evaluation:{" "}
              {evaluationViewing ? employeeName.get(evaluationViewing.employee_id) ?? "Employee" : "Employee"}
            </DialogTitle>
          </DialogHeader>

          {evaluationViewing ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3">
                <div className="text-sm text-muted-foreground">
                  <div>
                    <span className="font-medium text-foreground">Period:</span>{" "}
                    {periodName.get(evaluationViewing.period_id) ?? evaluationViewing.period_id}
                  </div>
                  <div>
                    <span className="font-medium text-foreground">Template:</span>{" "}
                    {templateName.get(evaluationViewing.template_id) ?? evaluationViewing.template_id}
                  </div>
                  <div>
                    <span className="font-medium text-foreground">Status:</span> {evaluationViewing.status}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="secondary" onClick={() => void shareEvaluation(evaluationViewing)}>
                    <Copy />
                    Share link
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void openEvaluation(evaluationViewing)}
                    disabled={evaluationViewLoading}
                  >
                    Refresh
                  </Button>
                </div>
              </div>

              {evaluationViewLoading ? (
                <div className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">Loading…</div>
              ) : evaluationViewCriteria.length === 0 ? (
                <div className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
                  No questions found for this template.
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-medium">My response</div>
                    <Button
                      type="button"
                      onClick={() => void submitMyResponses()}
                      disabled={evaluationViewLoading}
                    >
                      Submit
                    </Button>
                  </div>

                  <div className="space-y-3">
                    {evaluationViewCriteria.map((c, idx) => {
                      const d = evaluationDraft[c.id] ?? { score: null, comment: "" };
                      const numeric = isNumericQuestion(c.question_type);
                      const minMax = (() => {
                        const raw: any = c.options;
                        if (c.question_type === "LINEAR_SCALE" || c.question_type === "SCALE") {
                          const min = Number(raw?.min ?? 1);
                          const max = Number(raw?.max ?? 5);
                          return { min, max };
                        }
                        if (c.question_type === "RATING") {
                          const max = Number(raw?.max ?? 5);
                          return { min: 1, max };
                        }
                        return { min: 1, max: 5 };
                      })();

                      return (
                        <div key={c.id} className="overflow-hidden rounded-lg border bg-card shadow-sm">
                          <div className="grid grid-cols-[6px_1fr]">
                            <div className="bg-violet-600" />
                            <div className="p-4">
                              <div className="text-xs text-muted-foreground">Question {idx + 1}</div>
                              <div className="mt-1 font-medium">{c.name}</div>
                              {c.description ? (
                                <div className="mt-1 text-sm text-muted-foreground">{c.description}</div>
                              ) : null}

                              <div className="mt-4 grid gap-3 md:grid-cols-6">
                                {numeric ? (
                                  <div className="space-y-2 md:col-span-2">
                                    <Label>Score</Label>
                                    <Input
                                      type="number"
                                      min={minMax.min}
                                      max={minMax.max}
                                      step="1"
                                      value={d.score === null ? "" : String(d.score)}
                                      onChange={(e) =>
                                        setDraft(c.id, { score: e.target.value === "" ? null : Number(e.target.value) })
                                      }
                                      placeholder={`${minMax.min} - ${minMax.max}`}
                                    />
                                  </div>
                                ) : (
                                  <div className="space-y-2 md:col-span-2">
                                    <Label>Score</Label>
                                    <Input value="N/A" disabled />
                                  </div>
                                )}
                                <div className="space-y-2 md:col-span-4">
                                  <Label>Comment (optional)</Label>
                                  <Textarea
                                    value={d.comment}
                                    onChange={(e) => setDraft(c.id, { comment: e.target.value })}
                                    placeholder="Add notes, examples, or supporting feedback…"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="rounded-lg border bg-card">
                    <div className="border-b p-3 text-sm font-medium">All responses</div>
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Scorer</TableHead>
                          <TableHead>Question</TableHead>
                          <TableHead className="w-[120px]">Score</TableHead>
                          <TableHead>Comment</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {evaluationViewScores.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                              No responses yet.
                            </TableCell>
                          </TableRow>
                        ) : (
                          evaluationViewScores.map((s) => {
                            const q = evaluationViewCriteria.find((c) => c.id === s.criterion_id);
                            return (
                              <TableRow key={s.id}>
                                <TableCell>
                                  {s.scorer_employee_id ? employeeName.get(s.scorer_employee_id) ?? s.scorer_employee_id : "—"}
                                </TableCell>
                                <TableCell className="text-muted-foreground">{q?.name ?? s.criterion_id}</TableCell>
                                <TableCell>{s.score}</TableCell>
                                <TableCell className="text-muted-foreground">{s.comment ?? "—"}</TableCell>
                              </TableRow>
                            );
                          })
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirm !== null}
        title="Confirm delete"
        description={
          confirm
            ? `Delete ${confirm.kind} “${confirm.name}”? This cannot be undone.`
            : undefined
        }
        destructive
        confirmLabel="Delete"
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        onConfirm={() => {
          const current = confirm;
          if (!current) return;
          void (async () => {
            try {
              if (current.kind === "period") await deletePeriod(current.id);
              else if (current.kind === "template") await deleteTemplate(current.id);
              else await deleteEvaluation(current.id);
              toast.success("Deleted");
              setConfirm(null);
              await refresh();
            } catch (err) {
              toast.error(getErrorMessage(err));
            }
          })();
        }}
      />
    </div>
  );
}

function PeriodForm({
  form,
  onSubmit,
  submitLabel,
}: {
  form: ReturnType<typeof useForm<z.infer<typeof periodSchema>>>;
  onSubmit: (values: z.infer<typeof periodSchema>) => Promise<void>;
  submitLabel: string;
}) {
  return (
    <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
      <div className="space-y-2">
        <Label htmlFor="periodName">Name</Label>
        <Input id="periodName" {...form.register("name")} />
        {form.formState.errors.name ? (
          <div className="text-xs text-destructive">{form.formState.errors.name.message}</div>
        ) : null}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="starts_at">Start date</Label>
          <Input id="starts_at" type="date" {...form.register("starts_at")} />
          {form.formState.errors.starts_at ? (
            <div className="text-xs text-destructive">{form.formState.errors.starts_at.message}</div>
          ) : null}
        </div>
        <div className="space-y-2">
          <Label htmlFor="ends_at">End date</Label>
          <Input id="ends_at" type="date" {...form.register("ends_at")} />
          {form.formState.errors.ends_at ? (
            <div className="text-xs text-destructive">{form.formState.errors.ends_at.message}</div>
          ) : null}
        </div>
      </div>
      <div className="space-y-2">
        <Label>Status</Label>
        <Select value={form.watch("status")} onValueChange={(v) => form.setValue("status", v as any)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="PLANNED">PLANNED</SelectItem>
            <SelectItem value="ACTIVE">ACTIVE</SelectItem>
            <SelectItem value="CLOSED">CLOSED</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <DialogFooter>
        <Button type="submit" disabled={!form.formState.isValid || form.formState.isSubmitting}>
          {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}

function TemplateForm({
  form,
  criteria,
  criteriaLoading,
  onChangeCriteria,
  onLoadStandard,
  onSubmit,
  submitLabel,
}: {
  form: ReturnType<typeof useForm<z.infer<typeof templateSchema>>>;
  criteria: CriterionDraft[];
  criteriaLoading: boolean;
  onChangeCriteria: (next: CriterionDraft[]) => void;
  onLoadStandard: () => void;
  onSubmit: (values: z.infer<typeof templateSchema>) => Promise<void>;
  submitLabel: string;
}) {
  const [filePreviewByCriterion, setFilePreviewByCriterion] = useState<Record<string, File[]>>({});

  function updateCriterion(local_id: string, patch: Partial<CriterionDraft>) {
    onChangeCriteria(criteria.map((c) => (c.local_id === local_id ? { ...c, ...patch } : c)));
  }

  function moveCriterion(local_id: string, direction: -1 | 1) {
    const idx = criteria.findIndex((c) => c.local_id === local_id);
    if (idx < 0) return;
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= criteria.length) return;
    const next = [...criteria];
    const [item] = next.splice(idx, 1);
    next.splice(nextIdx, 0, item);
    onChangeCriteria(next);
  }

  function duplicateCriterion(local_id: string) {
    const idx = criteria.findIndex((c) => c.local_id === local_id);
    if (idx < 0) return;
    const base = criteria[idx];
    const next = [...criteria];
    next.splice(idx + 1, 0, { ...base, local_id: crypto.randomUUID() });
    onChangeCriteria(next);
  }

  function setQuestionType(local_id: string, question_type: CriterionDraft["question_type"]) {
    const defaults = (() => {
      if (question_type === "MULTIPLE_CHOICE" || question_type === "CHECKBOXES" || question_type === "DROPDOWN") {
        return ["Option 1", "Option 2"];
      }
      if (question_type === "MULTIPLE_CHOICE_GRID" || question_type === "CHECKBOX_GRID") {
        return { rows: ["Row 1"], cols: ["Column 1"] };
      }
      if (question_type === "LINEAR_SCALE" || question_type === "SCALE") {
        return { min: 1, max: 5, minLabel: "", maxLabel: "" };
      }
      if (question_type === "RATING") {
        return { max: 5 };
      }
      if (question_type === "FILE_UPLOAD") {
        return { maxFiles: 1, maxSizeMB: 10, accept: "" };
      }
      if (question_type === "SHORT_ANSWER" || question_type === "PARAGRAPH") {
        return { placeholder: "" };
      }
      return {};
    })();

    updateCriterion(local_id, { question_type, options: defaults });
  }

  function updateOption(local_id: string, index: number, value: string) {
    const c = criteria.find((x) => x.local_id === local_id);
    if (!c) return;
    const arr = Array.isArray(c.options) ? [...c.options] : [];
    arr[index] = value;
    updateCriterion(local_id, { options: arr });
  }

  function addOption(local_id: string) {
    const c = criteria.find((x) => x.local_id === local_id);
    if (!c) return;
    const arr = Array.isArray(c.options) ? c.options : [];
    updateCriterion(local_id, { options: [...arr, `Option ${arr.length + 1}`] });
  }

  function removeOption(local_id: string, index: number) {
    const c = criteria.find((x) => x.local_id === local_id);
    if (!c) return;
    const arr = Array.isArray(c.options) ? c.options : [];
    updateCriterion(local_id, { options: arr.filter((_, i) => i !== index) });
  }

  function updateGrid(local_id: string, key: "rows" | "cols", index: number, value: string) {
    const c = criteria.find((x) => x.local_id === local_id);
    if (!c) return;
    const current = c.options && typeof c.options === "object" ? c.options : {};
    const arr = Array.isArray(current[key]) ? [...current[key]] : [];
    arr[index] = value;
    updateCriterion(local_id, { options: { ...current, [key]: arr } });
  }

  function addGridItem(local_id: string, key: "rows" | "cols", label: string) {
    const c = criteria.find((x) => x.local_id === local_id);
    if (!c) return;
    const current = c.options && typeof c.options === "object" ? c.options : {};
    const arr = Array.isArray(current[key]) ? [...current[key]] : [];
    updateCriterion(local_id, { options: { ...current, [key]: [...arr, label] } });
  }

  function removeGridItem(local_id: string, key: "rows" | "cols", index: number) {
    const c = criteria.find((x) => x.local_id === local_id);
    if (!c) return;
    const current = c.options && typeof c.options === "object" ? c.options : {};
    const arr = Array.isArray(current[key]) ? current[key] : [];
    updateCriterion(local_id, { options: { ...current, [key]: arr.filter((_: any, i: number) => i !== index) } });
  }

  function addCriterion() {
    onChangeCriteria([
      ...criteria,
      {
        local_id: crypto.randomUUID(),
        name: "",
        description: "",
        kpi_code: "",
        question_type: "LINEAR_SCALE",
        options: { min: 1, max: 5, minLabel: "", maxLabel: "" },
      },
    ]);
  }

  function removeCriterion(local_id: string) {
    onChangeCriteria(criteria.filter((c) => c.local_id !== local_id));
  }

  return (
    <form className="space-y-5" onSubmit={form.handleSubmit(onSubmit)}>
      <div className="overflow-hidden rounded-lg border bg-card">
        <div className="h-2 bg-violet-600" />
        <div className="p-4">
        <div className="space-y-2">
          <Label htmlFor="templateName">Template title</Label>
          <Input id="templateName" placeholder="e.g. Quarterly Performance Review" {...form.register("name")} />
          {form.formState.errors.name ? (
            <div className="text-xs text-destructive">{form.formState.errors.name.message}</div>
          ) : null}
        </div>
        <div className="mt-4 space-y-2">
          <Label htmlFor="templateDesc">Description (optional)</Label>
          <Textarea
            id="templateDesc"
            placeholder="Describe the purpose, rating guidance, and expectations for evaluators."
            {...form.register("description")}
          />
        </div>
        <div className="mt-4 space-y-2">
          <Label>Rating scale</Label>
          <Select
            value={form.watch("rating_scale")}
            onValueChange={(v) => form.setValue("rating_scale", v as any)}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select a scale" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="FIVE_POINT">FIVE_POINT</SelectItem>
              <SelectItem value="TEN_POINT">TEN_POINT</SelectItem>
              <SelectItem value="CUSTOM">CUSTOM</SelectItem>
            </SelectContent>
          </Select>
        </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="text-xs text-muted-foreground">Questions</div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" onClick={onLoadStandard}>
            Use standard criteria
          </Button>
          <Button type="button" onClick={addCriterion}>
            <Plus />
            Add question
          </Button>
        </div>
      </div>

      {criteriaLoading ? (
        <div className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
          Loading questionsâ€¦
        </div>
      ) : criteria.length === 0 ? (
        <div className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
          No questions yet. Click <span className="font-medium">Use standard criteria</span> or{" "}
          <span className="font-medium">Add question</span>.
        </div>
      ) : (
        <div className="space-y-3">
          {criteria.map((c, idx) => (
            <div
              key={c.local_id}
              className="overflow-hidden rounded-lg border bg-card shadow-sm"
            >
              <div className="grid grid-cols-[6px_1fr]">
                <div className="bg-violet-600" />
                <div className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="text-xs text-muted-foreground">Question {idx + 1}</div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button type="button" variant="ghost" size="icon" aria-label="Question actions">
                          <MoreVertical />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => duplicateCriterion(c.local_id)}>
                          <Copy />
                          Duplicate
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={idx === 0}
                          onClick={() => moveCriterion(c.local_id, -1)}
                        >
                          <ArrowUp />
                          Move up
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          disabled={idx === criteria.length - 1}
                          onClick={() => moveCriterion(c.local_id, 1)}
                        >
                          <ArrowDown />
                          Move down
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => removeCriterion(c.local_id)}>
                          <Trash2 />
                          Delete
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  <div className="mt-3 grid gap-3 md:grid-cols-6">
                    <div className="space-y-2 md:col-span-4">
                      <Label>Title</Label>
                      <Input
                        value={c.name}
                        onChange={(e) => updateCriterion(c.local_id, { name: e.target.value })}
                        placeholder="e.g. Communication"
                      />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <Label>Type</Label>
                      <Select
                        value={c.question_type}
                        onValueChange={(v) =>
                          setQuestionType(c.local_id, v as CriterionDraft["question_type"])
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="SHORT_ANSWER">Short answer</SelectItem>
                          <SelectItem value="PARAGRAPH">Paragraph</SelectItem>
                          <SelectItem value="MULTIPLE_CHOICE">Multiple choice</SelectItem>
                          <SelectItem value="CHECKBOXES">Checkboxes</SelectItem>
                          <SelectItem value="DROPDOWN">Dropdown</SelectItem>
                          <SelectItem value="FILE_UPLOAD">File upload</SelectItem>
                          <SelectItem value="LINEAR_SCALE">Linear scale</SelectItem>
                          <SelectItem value="RATING">Rating</SelectItem>
                          <SelectItem value="MULTIPLE_CHOICE_GRID">Multiple choice grid</SelectItem>
                          <SelectItem value="CHECKBOX_GRID">Checkbox grid</SelectItem>
                          <SelectItem value="DATE">Date</SelectItem>
                          <SelectItem value="TIME">Time</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {c.question_type === "MULTIPLE_CHOICE" ||
                  c.question_type === "CHECKBOXES" ||
                  c.question_type === "DROPDOWN" ? (
                    <div className="mt-3 space-y-2">
                      <Label>Options</Label>
                      <div className="space-y-2">
                        {(Array.isArray(c.options) ? c.options : []).map((opt, optIdx) => (
                          <div key={optIdx} className="flex items-center gap-2">
                            <div className="flex h-9 w-9 items-center justify-center rounded-md border bg-background text-muted-foreground">
                              {c.question_type === "MULTIPLE_CHOICE" ? (
                                <span className="text-xs font-medium">
                                  {String.fromCharCode(65 + (optIdx % 26))}.)
                                </span>
                              ) : c.question_type === "CHECKBOXES" ? (
                                <Square className="h-4 w-4" />
                              ) : (
                                <ChevronDown className="h-4 w-4" />
                              )}
                            </div>
                            <Input
                              value={opt}
                              onChange={(e) => updateOption(c.local_id, optIdx, e.target.value)}
                              placeholder={`Option ${optIdx + 1}`}
                            />
                            <Button
                              type="button"
                              size="icon"
                              variant="outline"
                              aria-label="Remove option"
                              onClick={() => removeOption(c.local_id, optIdx)}
                            >
                              <Trash2 />
                            </Button>
                          </div>
                        ))}
                        <Button type="button" variant="outline" size="sm" onClick={() => addOption(c.local_id)}>
                          <Plus />
                          Add option
                        </Button>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {c.question_type === "MULTIPLE_CHOICE"
                          ? "Evaluators will select exactly one option."
                          : c.question_type === "CHECKBOXES"
                            ? "Evaluators can select multiple options."
                            : "Evaluators will pick one option from the dropdown."}
                      </div>
                    </div>
                  ) : null}

                  {c.question_type === "MULTIPLE_CHOICE_GRID" || c.question_type === "CHECKBOX_GRID" ? (
                    <div className="mt-3 space-y-3">
                      <Label>Grid</Label>
                      <div className="grid gap-3 md:grid-cols-2">
                        <div className="space-y-2">
                          <div className="text-xs text-muted-foreground">Rows</div>
                          {(Array.isArray(c.options?.rows) ? c.options.rows : []).map((r: any, rIdx: number) => (
                            <div key={rIdx} className="flex items-center gap-2">
                              <Input
                                value={String(r)}
                                onChange={(e) => updateGrid(c.local_id, "rows", rIdx, e.target.value)}
                                placeholder={`Row ${rIdx + 1}`}
                              />
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                aria-label="Remove row"
                                onClick={() => removeGridItem(c.local_id, "rows", rIdx)}
                              >
                                <Trash2 />
                              </Button>
                            </div>
                          ))}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => addGridItem(c.local_id, "rows", `Row ${(Array.isArray(c.options?.rows) ? c.options.rows.length : 0) + 1}`)}
                          >
                            <Plus />
                            Add row
                          </Button>
                        </div>
                        <div className="space-y-2">
                          <div className="text-xs text-muted-foreground">Columns</div>
                          {(Array.isArray(c.options?.cols) ? c.options.cols : []).map((r: any, cIdx: number) => (
                            <div key={cIdx} className="flex items-center gap-2">
                              <Input
                                value={String(r)}
                                onChange={(e) => updateGrid(c.local_id, "cols", cIdx, e.target.value)}
                                placeholder={`Column ${cIdx + 1}`}
                              />
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                aria-label="Remove column"
                                onClick={() => removeGridItem(c.local_id, "cols", cIdx)}
                              >
                                <Trash2 />
                              </Button>
                            </div>
                          ))}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => addGridItem(c.local_id, "cols", `Column ${(Array.isArray(c.options?.cols) ? c.options.cols.length : 0) + 1}`)}
                          >
                            <Plus />
                            Add column
                          </Button>
                        </div>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {c.question_type === "MULTIPLE_CHOICE_GRID"
                          ? "One choice per row."
                          : "Multiple choices per row."}
                      </div>
                    </div>
                  ) : null}

                  {c.question_type === "LINEAR_SCALE" || c.question_type === "SCALE" ? (
                    <div className="mt-3 space-y-3">
                      <Label>Linear scale</Label>
                      <div className="grid gap-3 md:grid-cols-2">
                        <div className="space-y-2">
                          <Label>Min</Label>
                          <Input
                            type="number"
                            value={String(c.options?.min ?? 1)}
                            onChange={(e) =>
                              updateCriterion(c.local_id, { options: { ...(c.options ?? {}), min: Number(e.target.value) } })
                            }
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Max</Label>
                          <Input
                            type="number"
                            value={String(c.options?.max ?? 5)}
                            onChange={(e) =>
                              updateCriterion(c.local_id, { options: { ...(c.options ?? {}), max: Number(e.target.value) } })
                            }
                          />
                        </div>
                      </div>
                      <div className="grid gap-3 md:grid-cols-2">
                        <div className="space-y-2">
                          <Label>Min label (optional)</Label>
                          <Input
                            value={String(c.options?.minLabel ?? "")}
                            onChange={(e) =>
                              updateCriterion(c.local_id, { options: { ...(c.options ?? {}), minLabel: e.target.value } })
                            }
                            placeholder="e.g. Needs improvement"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Max label (optional)</Label>
                          <Input
                            value={String(c.options?.maxLabel ?? "")}
                            onChange={(e) =>
                              updateCriterion(c.local_id, { options: { ...(c.options ?? {}), maxLabel: e.target.value } })
                            }
                            placeholder="e.g. Excellent"
                          />
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {c.question_type === "RATING" ? (
                    <div className="mt-3 space-y-2">
                      <Label>Rating</Label>
                      <div className="grid gap-3 md:grid-cols-2">
                        <div className="space-y-2">
                          <Label>Max (stars)</Label>
                          <Input
                            type="number"
                            min={2}
                            value={String(c.options?.max ?? 5)}
                            onChange={(e) =>
                              updateCriterion(c.local_id, { options: { ...(c.options ?? {}), max: Number(e.target.value) } })
                            }
                          />
                        </div>
                      </div>
                    </div>
                  ) : null}

                  {c.question_type === "SHORT_ANSWER" || c.question_type === "PARAGRAPH" ? (
                    <div className="mt-3 space-y-2">
                      <Label>Placeholder (optional)</Label>
                      <Input
                        value={String(c.options?.placeholder ?? "")}
                        onChange={(e) =>
                          updateCriterion(c.local_id, { options: { ...(c.options ?? {}), placeholder: e.target.value } })
                        }
                        placeholder="e.g. Type your answer"
                      />
                    </div>
                  ) : null}

                  {c.question_type === "FILE_UPLOAD" ? (
                    <div className="mt-3 space-y-3">
                      <div className="grid gap-3 md:grid-cols-3">
                        <div className="space-y-2">
                          <Label>Max files</Label>
                          <Input
                            type="number"
                            min={1}
                            value={String(c.options?.maxFiles ?? 1)}
                            onChange={(e) =>
                              updateCriterion(c.local_id, {
                                options: { ...(c.options ?? {}), maxFiles: Number(e.target.value) },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Max size (MB)</Label>
                          <Input
                            type="number"
                            min={1}
                            value={String(c.options?.maxSizeMB ?? 10)}
                            onChange={(e) =>
                              updateCriterion(c.local_id, {
                                options: { ...(c.options ?? {}), maxSizeMB: Number(e.target.value) },
                              })
                            }
                          />
                        </div>
                        <div className="space-y-2 md:col-span-1">
                          <Label>Accept (optional)</Label>
                          <Input
                            value={String(c.options?.accept ?? "")}
                            onChange={(e) =>
                              updateCriterion(c.local_id, {
                                options: { ...(c.options ?? {}), accept: e.target.value },
                              })
                            }
                            placeholder="Leave blank for any file"
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label>Upload preview</Label>
                        <Input
                          type="file"
                          multiple={Number(c.options?.maxFiles ?? 1) > 1}
                          accept={String(c.options?.accept ?? "").trim() || undefined}
                          onChange={(e) => {
                            const maxFiles = Math.max(1, Number(c.options?.maxFiles ?? 1));
                            const files = Array.from(e.target.files ?? []).slice(0, maxFiles);
                            setFilePreviewByCriterion((prev) => ({ ...prev, [c.local_id]: files }));
                          }}
                        />
                        {filePreviewByCriterion[c.local_id]?.length ? (
                          <div className="text-xs text-muted-foreground">
                            {filePreviewByCriterion[c.local_id].map((f) => f.name).join(", ")}
                          </div>
                        ) : (
                          <div className="text-xs text-muted-foreground">Selected file(s) will appear here.</div>
                        )}
                      </div>
                    </div>
                  ) : null}

                  <div className="mt-3 space-y-2">
                    <Label>Description (optional)</Label>
                    <Textarea
                      value={c.description}
                      onChange={(e) => updateCriterion(c.local_id, { description: e.target.value })}
                      placeholder="What good performance looks like for this criterion."
                    />
                  </div>

                  <div className="mt-3 space-y-2">
                    <Label>KPI code (optional)</Label>
                    <Input
                      value={c.kpi_code}
                      onChange={(e) => updateCriterion(c.local_id, { kpi_code: e.target.value })}
                      placeholder="e.g. KPI-COMM-01"
                    />
                  </div>

                  <div className="mt-3 flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => duplicateCriterion(c.local_id)}
                    >
                      <Copy />
                      Duplicate
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => removeCriterion(c.local_id)}
                    >
                      <Trash2 />
                      Delete
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <DialogFooter>
        <Button type="submit">{submitLabel}</Button>
      </DialogFooter>
    </form>
  );
}

function EvaluationForm({
  form,
  templateMode,
  onChangeTemplateMode,
  createTemplateForm,
  createTemplateCriteria,
  createTemplateCriteriaLoading,
  onChangeCreateTemplateCriteria,
  onLoadStandardCriteria,
  onSubmitCreateTemplate,
  templates,
  employees,
  onSubmit,
}: {
  form: ReturnType<typeof useForm<z.infer<typeof evaluationSchema>>>;
  templateMode: "select" | "create";
  onChangeTemplateMode: (next: "select" | "create") => void;
  createTemplateForm: ReturnType<typeof useForm<z.infer<typeof templateSchema>>>;
  createTemplateCriteria: CriterionDraft[];
  createTemplateCriteriaLoading: boolean;
  onChangeCreateTemplateCriteria: (next: CriterionDraft[]) => void;
  onLoadStandardCriteria: () => void;
  onSubmitCreateTemplate: (values: z.infer<typeof templateSchema>) => Promise<void>;
  templates: EvaluationTemplate[];
  employees: Employee[];
  onSubmit: (values: z.infer<typeof evaluationSchema>) => Promise<void>;
}) {
  if (templateMode === "create") {
    return (
      <div className="space-y-4">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-sm font-medium">Create template</div>
            <div className="text-xs text-muted-foreground">Save it, then use it for the evaluation.</div>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => onChangeTemplateMode("select")}>
            Back
          </Button>
        </div>
        <TemplateForm
          form={createTemplateForm}
          criteria={createTemplateCriteria}
          criteriaLoading={createTemplateCriteriaLoading}
          onChangeCriteria={onChangeCreateTemplateCriteria}
          onLoadStandard={onLoadStandardCriteria}
          onSubmit={onSubmitCreateTemplate}
          submitLabel="Save template"
        />
      </div>
    );
  }

  return (
    <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
      <div className="space-y-2">
        <div className="flex items-end justify-between gap-3">
          <div className="space-y-1">
            <Label>Template</Label>
            <div className="text-xs text-muted-foreground">
              Choose an existing template or create your own.
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChangeTemplateMode("create")}
          >
            Create template
          </Button>
        </div>

        <Select
          value={form.watch("template_id")}
          onValueChange={(v) => form.setValue("template_id", v, { shouldValidate: true })}
        >
          <SelectTrigger>
            <SelectValue placeholder="Select a template" />
          </SelectTrigger>
          <SelectContent>
            {templates.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {form.formState.errors.template_id ? (
          <div className="text-xs text-destructive">{form.formState.errors.template_id.message}</div>
        ) : null}
      </div>
      <div className="space-y-2">
        <Label>Employee</Label>
        <Select
          value={form.watch("employee_id")}
          onValueChange={(v) => form.setValue("employee_id", v, { shouldValidate: true })}
        >
          <SelectTrigger>
            <SelectValue placeholder="Select an employee" />
          </SelectTrigger>
          <SelectContent>
            {employees.map((e) => (
              <SelectItem key={e.id} value={e.id}>
                {e.full_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {form.formState.errors.employee_id ? (
          <div className="text-xs text-destructive">{form.formState.errors.employee_id.message}</div>
        ) : null}
      </div>
      <DialogFooter>
        <Button type="submit" disabled={!form.formState.isValid}>
          Create
        </Button>
      </DialogFooter>
    </form>
  );
}
