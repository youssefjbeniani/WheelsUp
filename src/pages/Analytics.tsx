import { z } from 'zod';
import { formatTnd, passRateFromCounts, schoolDate } from '@/lib/school';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/contexts/LanguageContext";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Legend } from "recharts";
import { format, subDays, parseISO } from "date-fns";
import { fr, arTN } from "date-fns/locale";
import { useState } from "react";

const axisTick = { fontSize: 12, fill: "hsl(var(--muted-foreground))" };
const chartTooltipStyle = {
  background: "hsl(var(--card))",
  border: "1px solid hsl(var(--border))",
  borderRadius: "8px",
};

const reportDays = z.array(z.object({
  day: z.string(),
  revenue: z.number(),
  practical: z.number(),
  theory: z.number(),
  examPrep: z.number(),
  parking: z.number().default(0),
}));

const Analytics = () => {
  const { t, language, text: localize } = useLanguage();
  const text = (fr: string, tn: string) => language === "tn" ? tn : fr;
  const { isAdmin } = useAuth();
  const now = parseISO(schoolDate());
  const [dateRange, setDateRange] = useState('30');
  const firstDay = subDays(now, Number(dateRange) - 1);
  const startDate = format(firstDay, 'yyyy-MM-dd');
  const endDate = schoolDate();

  const { data: stats, isLoading, isError, refetch } = useQuery({
    queryKey: ['analytics', startDate, endDate, isAdmin],
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.rpc('analytics_report', { p_from: startDate, p_to: endDate }).abortSignal(signal).single();
      if (error) throw error;
      return { ...data, daily: reportDays.parse(data.daily) };
    },
  });

  if (isError) return <div className="space-y-3 p-6"><p role="alert">{localize("Statistiques indisponibles.", "الإحصائيات ما تحمّلتش.")}</p><Button onClick={() => void refetch()}>{t.common.retry}</Button></div>;

  if (isLoading || !stats) {
    return (
      <div className="admin-page"><p role="status" className="admin-empty">{t.common.loading}</p></div>
    );
  }

  const activeStudents = stats.active_students;
  const graduatedStudents = stats.graduated_students;
  const totalRevenue = stats.net_revenue;
  const totalExpenses = stats.expenses;
  const pendingRevenue = stats.pending_revenue;
  const completedLessons = stats.completed_lessons;
  const passedExams = stats.exam_passes;
  const failedExams = stats.exam_failures;
  const examSuccessRate = passRateFromCounts(passedExams, failedExams);
  const dateLocale = language === 'tn' ? arTN : fr;
  const daily = stats.daily.map(day => ({ ...day, date: format(parseISO(day.day), 'd MMM', { locale: dateLocale }) }));

  const breakdowns = [
    {
      title: text("Résultats des examens", "نتائج الامتحانات"),
      items: [
        { name: t.exams.pass, value: passedExams },
        { name: t.exams.fail, value: failedExams },
      ],
    },
    {
      title: text("Statut des élèves", "حالات التلامذة"),
      items: [
        { name: t.students.statusActive, value: activeStudents },
        { name: t.students.statusGraduated, value: graduatedStudents },
        { name: t.students.statusInactive, value: stats.inactive_students },
        { name: t.students.statusSuspended, value: stats.suspended_students },
      ],
    },
    {
      title: text("État des véhicules", "حالة الكراهب"),
      items: [
        { name: text("Disponibles", "فارغة"), value: stats.available_vehicles },
        { name: text("En utilisation", "قيد الاستعمال"), value: stats.in_use_vehicles },
        { name: text("Maintenance", "في الصيانة"), value: stats.maintenance_vehicles },
        { name: text("Hors service", "خارج الخدمة"), value: stats.out_of_service_vehicles },
        { name: text("Total", "المجموع"), value: stats.total_vehicles },
      ],
    },
  ];

  return (
    <div className="admin-page admin-analytics">
      {/* Header */}
      <div className="admin-page-header">
        <div>
          <h1 className="tracking-tight">
            {t.analytics.title}
          </h1>
          <p className="text-muted-foreground mt-1">
            {t.analytics.subtitle}
          </p>
        </div>
        <Select value={dateRange} onValueChange={setDateRange}>
          <SelectTrigger aria-label={text("Période", "المدّة")} className="w-[180px]">
            <SelectValue placeholder={text("Période","المدّة")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7">{text("7 derniers jours","آخر 7 أيام")}</SelectItem>
            <SelectItem value="30">{text("30 derniers jours","آخر 30 يوم")}</SelectItem>
            <SelectItem value="90">{text("90 derniers jours","آخر 90 يوم")}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <dl className="report-metrics">
        <div>
          <dt>{text("Élèves actifs", "التلامذة الناشطين")}</dt>
          <dd>{activeStudents}</dd>
          <p>{text("Nouvelles inscriptions", "التسجيلات الجديدة")} <bdi>+{stats.new_students}</bdi></p>
        </div>
        <div>
          <dt>{text("Revenus", "المداخيل")}</dt>
          <dd><bdi>{formatTnd(totalRevenue, language)}</bdi></dd>
        </div>
        <div>
          <dt>{text("Taux de réussite", "نسبة النجاح")}</dt>
          <dd><bdi>{examSuccessRate === null ? "—" : examSuccessRate + "%"}</bdi></dd>
          <p><bdi>{passedExams}/{passedExams + failedExams}</bdi> {text("examens", "امتحان")}</p>
        </div>
        <div>
          <dt>{text("Leçons terminées", "الحصص اللي كملوا")}</dt>
          <dd>{completedLessons}</dd>
          <p>{text("sur", "من")} {stats.lessons} {text("leçons planifiées ou terminées", "حصّة مبرمجة ولا كملت")}</p>
        </div>
      </dl>

      <Card className="report-chart report-chart-primary">
        <CardHeader>
          <h2 className="text-lg font-semibold">{text("Évolution des revenus", "تطوّر المداخيل")}</h2>
          <CardDescription>{text("Revenus journaliers en TND", "المداخيل اليومية بالدينار")}</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300} minWidth={0}>
            <LineChart data={daily} margin={{ right: 12, top: 6 }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="date" tick={axisTick} tickLine={false} axisLine={false} minTickGap={20} />
              <YAxis width={52} tick={axisTick} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={chartTooltipStyle} formatter={value => formatTnd(Number(value), language)} />
              <Line
                type="monotone"
                dataKey="revenue"
                name={text("Revenus", "المداخيل")}
                stroke="hsl(var(--primary))"
                strokeWidth={2}
                dot={daily.length === 1}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {isAdmin && (
        <dl className="report-ledger">
          <div>
            <dt>{text("Dépenses", "المصاريف")}</dt>
            <dd><bdi>{formatTnd(totalExpenses, language)}</bdi></dd>
          </div>
          <div>
            <dt>{text("Solde de trésorerie", "الصافي")}</dt>
            <dd><bdi>{formatTnd(totalRevenue - totalExpenses, language)}</bdi></dd>
          </div>
        </dl>
      )}

      <div className="report-support">
        <Card className="report-chart">
          <CardHeader>
            <h2 className="text-base font-semibold">{text("Activité des leçons", "متابعة الحصص")}</h2>
            <CardDescription>{text("Leçons par type", "الحصص حسب الصنف")}</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={210} minWidth={0}>
              <BarChart data={daily} margin={{ right: 8 }}>
                <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="date" tick={axisTick} tickLine={false} axisLine={false} minTickGap={18} />
                <YAxis width={30} tick={axisTick} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={chartTooltipStyle} />
                <Legend />
                <Bar dataKey="practical" name={t.schedule.practical} fill="hsl(var(--primary))" stackId="lesson-type" isAnimationActive={false} />
                <Bar dataKey="theory" name={t.schedule.theory} fill="hsl(var(--admin-cool))" stackId="lesson-type" isAnimationActive={false} />
                <Bar dataKey="examPrep" name={t.schedule.examPrep} fill="hsl(var(--admin-earth))" stackId="lesson-type" isAnimationActive={false} />
                <Bar dataKey="parking" name={t.schedule.parking} fill="hsl(var(--secondary))" stackId="lesson-type" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <div className="report-breakdowns">
          {breakdowns.map(group => (
            <section key={group.title}>
              <h2>{group.title}</h2>
              <dl>
                {group.items.map(item => (
                  <div key={item.name}>
                    <dt>{item.name}</dt>
                    <dd>{item.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>

      <dl className="report-metrics">
        <div><dt>{text("Élèves diplômés", "التلامذة المتخرّجين")}</dt><dd>{graduatedStudents}</dd></div>
        <div><dt>{text("Moniteurs actifs", "المعلمين النشطين")}</dt><dd>{stats.active_instructors}</dd></div>
        <div><dt>{text("Véhicules disponibles", "الكراهب الفارغة")}</dt><dd>{stats.available_vehicles}</dd></div>
        <div><dt>{text("Paiements en attente", "الخلاص في الانتظار")}</dt><dd><bdi>{formatTnd(pendingRevenue, language)}</bdi></dd></div>
      </dl>
    </div>
  );
};

export default Analytics;
