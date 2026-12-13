import type { LucideIcon } from 'lucide-react';
import { errorMessage } from '@/lib/errors';
import type { Tables } from '@/integrations/supabase/types';
import { readPages } from '@/lib/readPages';
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Plus, Calendar, Clock, MapPin, CheckCircle, XCircle, HelpCircle, Edit, Trash2 } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { ExamForm } from "@/components/forms/ExamForm";
import { DeleteConfirmDialog } from "@/components/DeleteConfirmDialog";
import { useToast } from "@/hooks/use-toast";
import { format, parseISO } from "date-fns";
import { fr, arTN } from "date-fns/locale";
import { passRate, schoolDate, schoolTime } from "@/lib/school";
import { examTypeLabel } from '@/lib/training-types';

function getInitials(name: string) {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase();
}

type Exam = Tables<'exams'> & { student?: Pick<Tables<'students'>, 'first_name' | 'last_name'> | null };

const Exams = () => {
  const { t, language, text: localize } = useLanguage();
  const { isAdmin, isStaff } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [examToDelete, setExamToDelete] = useState<string | null>(null);

  const { data: exams = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['exams'],
    queryFn: async () => {
      const data = await readPages((from, to) => supabase
        .from('exams')
        .select(`
          *,
          student:students(first_name, last_name)
        `)
        .order('exam_date', { ascending: false })
        .order('id').range(from, to));
      return data;
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('exams').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ predicate: ({ queryKey }) => ["dashboard-stats","analytics","student-history"].includes(String(queryKey[0])) });
      queryClient.invalidateQueries({ queryKey: ['exams'] });
      toast({ title: t.common.success, description: localize('Examen supprimé', "تفسخ الامتحان.") });
      setDeleteDialogOpen(false);
    },
    onError: (error: unknown) => {
      toast({ title: t.common.error, description: errorMessage(error, language), variant: 'destructive' });
    },
  });

  const today = schoolDate();
  const now = schoolTime();
  const upcomingExams = exams.filter(e => (e.result ?? 'pending') === 'pending' && (e.exam_date > today || (e.exam_date === today && (!e.exam_time || e.exam_time >= now))));
  const pastExams = exams.filter(e => !upcomingExams.includes(e));
  
  const passedExams = pastExams.filter(e => e.result === 'pass').length;
  const successRate = passRate(pastExams);

  const statusStyles: Record<string, string> = {
    pending: "bg-primary/10 text-primary border-primary/20",
    pass: "bg-success/10 text-success border-success/25",
    fail: "bg-destructive/10 text-destructive border-destructive/20",
    absent: "bg-muted text-muted-foreground border-muted",
  };

  const statusLabels: Record<string, string> = {
    pending: t.exams.pending,
    pass: t.exams.pass,
    fail: t.exams.fail,
    absent: t.exams.absent,
  };

  const statusIcons: Record<string, LucideIcon> = {
    pending: HelpCircle,
    pass: CheckCircle,
    fail: XCircle,
    absent: HelpCircle,
  };

  const typeStyles: Record<string, string> = {
    theory: "bg-accent/10 text-accent-foreground",
    practical: "bg-primary/10 text-primary",
    parking: "bg-secondary/15 text-secondary",
  };

  const handleEdit = (exam: Exam) => {
    setSelectedExam(exam);
    setFormOpen(true);
  };

  const handleDelete = (id: string) => {
    setExamToDelete(id);
    setDeleteDialogOpen(true);
  };

  const handleAdd = () => {
    setSelectedExam(null);
    setFormOpen(true);
  };

  const ExamCard = ({ exam }: { exam: Exam }) => {
    const StatusIcon = statusIcons[exam.result || 'pending'];
    const studentName = `${exam.student?.first_name || ''} ${exam.student?.last_name || ''}`;
    
    return (
      <Card 
        className="relative"
      >
        <CardContent className="p-5">
          <div className="flex items-start gap-4">
            <Avatar className="h-12 w-12 shrink-0">
              <AvatarFallback className="bg-primary/10 text-primary font-medium">
                {getInitials(studentName)}
              </AvatarFallback>
            </Avatar>
            
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <h3 className="font-semibold">{studentName}</h3>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <Badge className={typeStyles[exam.exam_type || 'theory']}>
                      {examTypeLabel(exam.exam_type, t.exams)}
                    </Badge>
                    <Badge variant="outline" className={statusStyles[exam.result || 'pending']}>
                      <StatusIcon className="me-1 h-3 w-3" />
                      {statusLabels[exam.result || 'pending']}
                    </Badge>
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-sm text-muted-foreground">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4" />
                  <span>
                    {exam.exam_date ? format(parseISO(exam.exam_date), 'd MMMM yyyy', { locale: language === 'fr' ? fr : arTN }) : '-'}
                  </span>
                  {exam.exam_time && (
                    <>
                      <Clock className="h-4 w-4 ml-2" />
                      <span>{exam.exam_time.slice(0, 5)}</span>
                    </>
                  )}
                </div>
                {exam.location && (
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4" />
                    <span className="truncate">{exam.location}</span>
                  </div>
                )}
                {exam.score !== null && (
                  <div className="text-sm">
                    <span className="text-muted-foreground">{t.exams.score}: </span>
                    <span className="font-medium text-foreground">{exam.score}/100</span>
                  </div>
                )}
              </div>
            </div>

            {isStaff && (
              <div className="flex justify-end gap-1">
                <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={t.common.edit} onClick={() => handleEdit(exam)}>
                  <Edit className="h-4 w-4" />
                </Button>
                {isAdmin && (
                  <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" aria-label={t.common.delete} onClick={() => handleDelete(exam.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  if (isError) {
    return <div className="space-y-3 p-6"><p role="alert" className="text-destructive">{t.common.unavailable}</p><Button variant="outline" onClick={() => void refetch()}>{t.common.retry}</Button></div>;
  }

  return (
    <>
      <div className="admin-page">
        {/* Header */}
        <div className="admin-page-header">
          <div>
            <h1 className="tracking-tight">{t.exams.title}</h1>
            <p className="text-muted-foreground mt-1">{t.exams.subtitle}</p>
          </div>
          {isStaff && (
            <Button className="gap-2" onClick={handleAdd}>
              <Plus className="h-4 w-4" />
              {t.exams.newExam}
            </Button>
          )}
        </div>

        {/* Stats */}
        <div className="admin-metrics">
          <Card className="shadow-card">
            <CardContent className="p-4 flex items-center gap-4">
              <div>
                <p className="text-2xl font-bold">{upcomingExams.length}</p>
                <p className="text-sm text-muted-foreground">{t.exams.upcoming}</p>
              </div>
            </CardContent>
          </Card>
          <Card className="shadow-card">
            <CardContent className="p-4 flex items-center gap-4">
              <div>
                <p className="text-2xl font-bold">{successRate === null ? "—" : successRate + "%"}</p>
                <p className="text-sm text-muted-foreground">{t.exams.successRate}</p>
              </div>
            </CardContent>
          </Card>
          <Card className="shadow-card">
            <CardContent className="p-4 flex items-center gap-4">
              <div>
                <p className="text-2xl font-bold">{passedExams}</p>
                <p className="text-sm text-muted-foreground">{t.exams.thisMonthSuccess}</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Exams Tabs */}
        <Tabs defaultValue="upcoming">
          <TabsList className="admin-section-tabs">
            <TabsTrigger value="upcoming">{t.exams.upcoming} ({upcomingExams.length})</TabsTrigger>
            <TabsTrigger value="past">{t.exams.past} ({pastExams.length})</TabsTrigger>
          </TabsList>
          
          <TabsContent value="upcoming" className="mt-6">
            {isLoading ? (
              <p className="text-center py-8 text-muted-foreground">{t.common.loading}</p>
            ) : upcomingExams.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-2">
                {upcomingExams.map(exam => (
                  <ExamCard key={exam.id} exam={exam} />
                ))}
              </div>
            ) : (
              <p className="text-center py-8 text-muted-foreground">{t.common.noData}</p>
            )}
          </TabsContent>
          
          <TabsContent value="past" className="mt-6">
            {isLoading ? (
              <p className="text-center py-8 text-muted-foreground">{t.common.loading}</p>
            ) : pastExams.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-2">
                {pastExams.map(exam => (
                  <ExamCard key={exam.id} exam={exam} />
                ))}
              </div>
            ) : (
              <p className="text-center py-8 text-muted-foreground">{t.common.noData}</p>
            )}
          </TabsContent>
        </Tabs>
      </div>

      <ExamForm
        open={formOpen}
        onOpenChange={setFormOpen}
        exam={selectedExam}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ['exams'] })}
      />

      <DeleteConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={() => examToDelete && deleteMutation.mutate(examToDelete)}
        isLoading={deleteMutation.isPending}
      />
    </>
  );
};

export default Exams;
