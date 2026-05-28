import { requireSupabase } from "@/lib/supabase/require";

export type EvaluationPeriodStatus = "PLANNED" | "ACTIVE" | "CLOSED";
export type EvaluationStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "REVIEWED"
  | "APPROVED"
  | "REJECTED";

export type EvaluationPeriod = {
  id: string;
  name: string;
  starts_at: string;
  ends_at: string;
  status: EvaluationPeriodStatus;
  created_at: string;
};

export type EvaluationTemplate = {
  id: string;
  name: string;
  description: string | null;
  rating_scale: "FIVE_POINT" | "TEN_POINT" | "CUSTOM";
  created_at: string;
  criteria_count?: number;
};

export type EvaluationTemplateCriterion = {
  id: string;
  template_id: string;
  name: string;
  description: string | null;
  weight: number;
  kpi_code: string | null;
  question_type:
    | "SCALE"
    | "SHORT_ANSWER"
    | "PARAGRAPH"
    | "MULTIPLE_CHOICE"
    | "CHECKBOXES"
    | "DROPDOWN"
    | "FILE_UPLOAD"
    | "LINEAR_SCALE"
    | "RATING"
    | "MULTIPLE_CHOICE_GRID"
    | "CHECKBOX_GRID"
    | "DATE"
    | "TIME";
  options: any;
  archived_at: string | null;
  created_at: string;
};

export type Evaluation = {
  id: string;
  period_id: string;
  template_id: string;
  employee_id: string;
  evaluator_id: string | null;
  status: EvaluationStatus;
  total_score: number | null;
  created_at: string;
};

export type EvaluationScore = {
  id: string;
  evaluation_id: string;
  criterion_id: string;
  scorer_employee_id: string | null;
  score: number;
  comment: string | null;
  created_at: string;
};

export async function listPeriods() {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("evaluation_periods")
    .select("id,name,starts_at,ends_at,status,created_at")
    .order("starts_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as EvaluationPeriod[];
}

export async function createPeriod(input: {
  name: string;
  starts_at: string;
  ends_at: string;
  status: EvaluationPeriodStatus;
}) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("evaluation_periods")
    .insert(input)
    .select("id,name,starts_at,ends_at,status,created_at")
    .single();
  if (error) throw error;
  return data as EvaluationPeriod;
}

export async function updatePeriod(
  id: string,
  input: Partial<{
    name: string;
    starts_at: string;
    ends_at: string;
    status: EvaluationPeriodStatus;
  }>,
) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("evaluation_periods")
    .update(input)
    .eq("id", id)
    .select("id,name,starts_at,ends_at,status,created_at")
    .single();
  if (error) throw error;
  return data as EvaluationPeriod;
}

export async function deletePeriod(id: string) {
  const supabase = requireSupabase();
  const { error } = await supabase.from("evaluation_periods").delete().eq("id", id);
  if (error) throw error;
}

export async function listTemplates() {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("evaluation_templates")
    .select("id,name,description,rating_scale,created_at,evaluation_template_criteria(count)")
    .order("name");
  if (error) throw error;

  return (data ?? []).map((row: any) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    rating_scale: row.rating_scale,
    created_at: row.created_at,
    criteria_count: row.evaluation_template_criteria?.[0]?.count ?? 0,
  })) as EvaluationTemplate[];
}

export async function createTemplate(input: {
  name: string;
  description?: string;
  rating_scale: EvaluationTemplate["rating_scale"];
}) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("evaluation_templates")
    .insert({
      name: input.name,
      description: input.description ?? null,
      rating_scale: input.rating_scale,
    })
    .select("id,name,description,rating_scale,created_at")
    .single();
  if (error) throw error;
  return data as EvaluationTemplate;
}

export async function updateTemplate(
  id: string,
  input: Partial<{
    name: string;
    description: string | null;
    rating_scale: EvaluationTemplate["rating_scale"];
  }>,
) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("evaluation_templates")
    .update(input)
    .eq("id", id)
    .select("id,name,description,rating_scale,created_at")
    .single();
  if (error) throw error;
  return data as EvaluationTemplate;
}

export async function deleteTemplate(id: string) {
  const supabase = requireSupabase();
  const { error } = await supabase.from("evaluation_templates").delete().eq("id", id);
  if (error) throw error;
}

export async function listTemplateCriteria(template_id: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("evaluation_template_criteria")
    .select(
      "id,template_id,name,description,weight,kpi_code,question_type,options,archived_at,created_at",
    )
    .eq("template_id", template_id)
    .is("archived_at", null)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as EvaluationTemplateCriterion[];
}

export async function replaceTemplateCriteria(
  template_id: string,
  criteria: Array<{
    name: string;
    description?: string | null;
    weight: number;
    kpi_code?: string | null;
    question_type: EvaluationTemplateCriterion["question_type"];
    options?: any;
  }>,
) {
  const supabase = requireSupabase();

  const normalized = criteria.map((c) => ({
    template_id,
    name: c.name,
    description: c.description ?? null,
    weight: c.weight,
    kpi_code: c.kpi_code ?? null,
    question_type: c.question_type,
    options: c.options ?? [],
    archived_at: null as string | null,
  }));

  const desiredNames = new Set(normalized.map((c) => c.name));

  const { data: existing, error: existingErr } = await supabase
    .from("evaluation_template_criteria")
    .select("id,name")
    .eq("template_id", template_id)
    .is("archived_at", null);
  if (existingErr) throw existingErr;

  if (normalized.length > 0) {
    const { error: upsertErr } = await supabase
      .from("evaluation_template_criteria")
      .upsert(normalized, { onConflict: "template_id,name" });
    if (upsertErr) throw upsertErr;
  }

  const toArchiveIds = (existing ?? [])
    .filter((row: any) => !desiredNames.has(String(row.name)))
    .map((row: any) => String(row.id));

  if (toArchiveIds.length > 0) {
    const { error: archiveErr } = await supabase
      .from("evaluation_template_criteria")
      .update({ archived_at: new Date().toISOString() })
      .in("id", toArchiveIds);
    if (archiveErr) throw archiveErr;
  }

  return await listTemplateCriteria(template_id);
}

export async function listEvaluations() {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("evaluations")
    .select(
      "id,period_id,template_id,employee_id,evaluator_id,status,total_score,created_at",
    )
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Evaluation[];
}

export async function createEvaluation(input: {
  period_id: string;
  template_id: string;
  employee_id: string;
  evaluator_id?: string | null;
}) {
  const supabase = requireSupabase();
  const normalized = {
    ...input,
    evaluator_id: input.evaluator_id ?? null,
    status: "DRAFT" as const,
  };

  const { data, error } = await supabase
    .from("evaluations")
    .insert(normalized)
    .select("id,period_id,template_id,employee_id,evaluator_id,status,total_score,created_at")
    .single();

  if (!error) return data as Evaluation;

  // If the row already exists (unique constraint), fetch and return it so the UI can open it.
  const code = (error as any)?.code;
  if (code === "23505") {
    const { data: existing, error: fetchErr } = await supabase
      .from("evaluations")
      .select("id,period_id,template_id,employee_id,evaluator_id,status,total_score,created_at")
      .eq("period_id", input.period_id)
      .eq("template_id", input.template_id)
      .eq("employee_id", input.employee_id)
      .maybeSingle();
    if (!fetchErr && existing) return existing as Evaluation;
  }

  throw error;
}

export async function updateEvaluation(
  id: string,
  input: Partial<{
    evaluator_id: string | null;
    status: EvaluationStatus;
    total_score: number | null;
  }>,
) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("evaluations")
    .update(input)
    .eq("id", id)
    .select(
      "id,period_id,template_id,employee_id,evaluator_id,status,total_score,created_at",
    )
    .single();
  if (error) throw error;
  return data as Evaluation;
}

export async function deleteEvaluation(id: string) {
  const supabase = requireSupabase();
  const { error } = await supabase.from("evaluations").delete().eq("id", id);
  if (error) throw error;
}

export async function listEvaluationScores(evaluation_id: string) {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("evaluation_scores")
    .select("id,evaluation_id,criterion_id,scorer_employee_id,score,comment,created_at")
    .eq("evaluation_id", evaluation_id)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as EvaluationScore[];
}

export async function upsertEvaluationScores(input: {
  evaluation_id: string;
  scorer_employee_id: string | null;
  scores: Array<{
    criterion_id: string;
    score: number;
    comment?: string | null;
  }>;
}) {
  const supabase = requireSupabase();
  const rows = input.scores.map((s) => ({
    evaluation_id: input.evaluation_id,
    criterion_id: s.criterion_id,
    scorer_employee_id: input.scorer_employee_id,
    score: s.score,
    comment: s.comment ?? null,
  }));

  const { data, error } = await supabase
    .from("evaluation_scores")
    .upsert(rows, { onConflict: "evaluation_id,criterion_id,scorer_employee_id" })
    .select("id,evaluation_id,criterion_id,scorer_employee_id,score,comment,created_at");
  if (error) throw error;
  return (data ?? []) as EvaluationScore[];
}
