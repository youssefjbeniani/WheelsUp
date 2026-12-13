import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { StudentDocuments } from './StudentDocuments';
import { readPages } from '@/lib/readPages';
import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { fr, arTN } from 'date-fns/locale';
import { formatTnd } from '@/lib/school';
import { examTypeLabel, lessonTypeLabel } from '@/lib/training-types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Dialog, 
  DialogContent, 
  DialogTitle 
} from '@/components/ui/dialog';
import { 
  Mail, 
  Phone, 
  MapPin, 
  Calendar, 
  CreditCard, 
  GraduationCap, 
  FileText,
  User,
  BookOpen,
  Car
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/contexts/LanguageContext';

interface Student {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string;
  status: string;
  license_type: string;
  theory_progress: number;
  practical_progress: number;
  registration_date: string;
  date_of_birth: string | null;
  address: string | null;
  cin: string | null;
}

interface StudentProfileCardProps {
  standalone?: boolean;
  initialTab?: string;
  student: Student;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function StudentProfileCard({ student, open, onOpenChange, standalone = false, initialTab = 'info' }: StudentProfileCardProps) {
  const { t, language } = useLanguage();
  const { isAdmin } = useAuth();
  const tabs = ['info', 'progress', 'exams', 'payments', ...(isAdmin ? ['documents'] : [])];
  const text = (fr: string, tn: string) => language === "tn" ? tn : fr;
  const Heading = standalone ? "h1" : DialogTitle;
  const { data, isLoading, isError } = useQuery({
    queryKey: ['student-history', student.id],
    enabled: open,
    queryFn: async ({ signal }) => {
      const [exams, payments, lessons] = await Promise.all([
        readPages((from, to) => supabase.from('exams').select('*').eq('student_id', student.id).order('exam_date', { ascending: false }).order('id').range(from, to).abortSignal(signal)),
        readPages((from, to) => supabase.from('payments').select('*').eq('student_id', student.id).order('payment_date', { ascending: false }).order('id').range(from, to).abortSignal(signal)),
        supabase.from('lessons').select('*').eq('student_id', student.id).order('scheduled_date', { ascending: false }).order('start_time', { ascending: false }).limit(10).abortSignal(signal),
      ]);
      if (lessons.error) throw lessons.error;
      return { exams, payments, lessons: lessons.data ?? [] };
    },
  });
  const { exams = [], payments = [], lessons = [] } = data ?? {};
  const formatDate = (value: string) => format(parseISO(value), 'd MMM yyyy', { locale: language === 'tn' ? arTN : fr });
  const studentStatus: Record<string, string> = { active: t.students.statusActive, graduated: t.students.statusGraduated, inactive: t.students.statusInactive, suspended: t.students.statusSuspended };
  const paymentStatus: Record<string, string> = { completed: t.payments.completed, pending: t.payments.pending, refunded: t.payments.refunded, cancelled: t.payments.cancelled };

  const getInitials = (firstName: string, lastName: string) => {
    return `${firstName[0] || ''}${lastName[0] || ''}`.toUpperCase();
  };

  const totalPaid = payments.filter(p => p.status === 'completed').reduce((sum, p) => sum + Number(p.amount), 0);
  const passedExams = exams.filter(e => e.result === 'pass').length;
  const totalExams = exams.length;

  const content = <>

        {/* Header */}
        <div className="border-b bg-muted/50 p-4 pe-10 sm:p-6 sm:pe-12">
          <div className="flex items-start gap-4">
            <Avatar className="h-12 w-12 shrink-0 sm:h-14 sm:w-14">
              <AvatarFallback className="bg-accent text-accent-foreground font-semibold">
                {getInitials(student.first_name, student.last_name)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <Heading className="text-2xl font-semibold [overflow-wrap:anywhere]"><bdi>{student.first_name} {student.last_name}</bdi></Heading>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <Badge variant="secondary">
                  {t.students.licenseType} {student.license_type}
                </Badge>
                <Badge variant="outline">
                  {studentStatus[student.status] ?? '—'}
                </Badge>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {text("Inscrit le", "مسجّل نهار")} {formatDate(student.registration_date)}
              </p>
            </div>
          </div>
        </div>

        {(isLoading || isError) && <p className="px-6 pt-4" role={isError ? "alert" : "status"}>{isError ? (language === "tn" ? "ما نجمناش نحملوا السجل." : "Historique indisponible.") : t.common.loading}</p>}

        <Tabs defaultValue={tabs.includes(initialTab) ? initialTab : 'info'} className="p-4">
          <TabsList className="admin-section-tabs">
            <TabsTrigger aria-label={language === 'tn' ? 'المعلومات' : 'Informations'} value="info" className="gap-1">
              <User className="h-4 w-4" />
              <span className="text-xs sm:text-sm">{text("Infos", "المعلومات")}</span>
            </TabsTrigger>
            <TabsTrigger aria-label={language === 'tn' ? 'التقدم' : 'Progression'} value="progress" className="gap-1">
              <BookOpen className="h-4 w-4" />
              <span className="text-xs sm:text-sm">{text("Progression", "التقدم")}</span>
            </TabsTrigger>
            <TabsTrigger aria-label={t.exams.title} value="exams" className="gap-1">
              <GraduationCap className="h-4 w-4" />
              <span className="text-xs sm:text-sm">{t.exams.title}</span>
            </TabsTrigger>
            <TabsTrigger aria-label={t.payments.title} value="payments" className="gap-1">
              <CreditCard className="h-4 w-4" />
              <span className="text-xs sm:text-sm">{t.payments.title}</span>
            </TabsTrigger>
            {isAdmin && <TabsTrigger value="documents" aria-label={text("Documents", "الوثايق")} className="gap-1">
              <FileText className="h-4 w-4" />
              <span className="text-xs sm:text-sm">{text("Documents", "الوثايق")}</span>
            </TabsTrigger>}
          </TabsList>

          {/* Personal Info Tab */}
          <TabsContent value="info" className="mt-4 space-y-4">
            <div className="grid gap-3">
              {student.email && (
                <div className="flex items-center gap-3 text-sm">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <bdi className="[overflow-wrap:anywhere]">{student.email}</bdi>
                </div>
              )}
              <div className="flex items-center gap-3 text-sm">
                <Phone className="h-4 w-4 text-muted-foreground" />
                <bdi dir="ltr">{student.phone}</bdi>
              </div>
              {student.address && (
                <div className="flex items-center gap-3 text-sm">
                  <MapPin className="h-4 w-4 text-muted-foreground" />
                  <span>{student.address}</span>
                </div>
              )}
              {student.date_of_birth && (
                <div className="flex items-center gap-3 text-sm">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span>{text("Né le", "تولد نهار")} {formatDate(student.date_of_birth)}</span>
                </div>
              )}
              {student.cin && (
                <div className="flex items-center gap-3 text-sm">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <span>{t.students.cin} <bdi>{student.cin}</bdi></span>
                </div>
              )}
            </div>
          </TabsContent>

          {/* Progress Tab */}
          <TabsContent value="progress" className="mt-4 space-y-4"><div hidden={isLoading || isError}>
            <Card>
              <CardContent className="p-4 space-y-4">
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-muted-foreground">{text("Code théorique","الكود")}</span>
                    <span className="font-medium">{student.theory_progress}%</span>
                  </div>
                  <Progress value={student.theory_progress} className="h-2" />
                </div>
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-muted-foreground">{text("Conduite pratique","السياقة")}</span>
                    <span className="font-medium">{student.practical_progress}%</span>
                  </div>
                  <Progress value={student.practical_progress} className="h-2" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="py-3 px-4">
                <CardTitle className="text-sm font-medium flex items-center gap-2">
                  <Car className="h-4 w-4" />
                  {text("Dernières leçons","آخر الحصص")}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                {lessons.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{text("Aucune leçon","ما فمّاش حصص")}</p>
                ) : (
                  <div className="space-y-2">
                    {lessons.slice(0, 5).map((lesson) => (
                      <div key={lesson.id} className="flex justify-between text-sm">
                        <span>{formatDate(lesson.scheduled_date)}</span>
                        <Badge variant="outline" className="text-xs">
                          {lessonTypeLabel(lesson.lesson_type, t.schedule)}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div></TabsContent>

          {/* Exams Tab */}
          <TabsContent value="exams" className="mt-4"><div hidden={isLoading || isError}>
            <Card>
              <CardHeader className="py-3 px-4">
                <CardTitle className="text-sm font-medium">
                  {passedExams}/{totalExams} {text("examens réussis","امتحانات ناجحة")}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                {exams.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{text("Aucun examen enregistré","ما فماش امتحانات")}</p>
                ) : (
                  <div className="space-y-2">
                    {exams.map((exam) => (
                      <div key={exam.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/50">
                        <div>
                          <p className="text-sm font-medium">
                            {examTypeLabel(exam.exam_type, t.exams)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {formatDate(exam.exam_date)}
                          </p>
                        </div>
                        <Badge 
                          variant="outline" 
                          className={exam.result === 'pass' ? 'bg-success/10 text-success' : exam.result === 'fail' ? 'bg-destructive/10 text-destructive' : ''}
                        >
                          {exam.result === 'pass' ? t.exams.pass : exam.result === 'fail' ? t.exams.fail : exam.result === 'absent' ? t.exams.absent : t.exams.pending}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div></TabsContent>

          {/* Payments Tab */}
          <TabsContent value="payments" className="mt-4"><div hidden={isLoading || isError}>
            <Card>
              <CardHeader className="py-3 px-4">
                <CardTitle className="text-sm font-medium">
                  {text("Total payé","المجموع المدفوع")} {formatTnd(totalPaid, language)}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                {payments.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{text("Aucun paiement enregistré","ما فماش دفوعات")}</p>
                ) : (
                  <div className="space-y-2">
                    {payments.map((payment) => (
                      <div key={payment.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/50">
                        <div>
                          <p className="text-sm font-medium">{formatTnd(Number(payment.amount), language)}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatDate(payment.payment_date)}
                          </p>
                        </div>
                        <Badge 
                          variant="outline" 
                          className={payment.status === 'completed' ? 'bg-success/10 text-success' : 'bg-warning/10 text-warning'}
                        >
                          {paymentStatus[payment.status ?? ''] ?? '—'}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div></TabsContent>
          {isAdmin && <TabsContent value="documents" className="mt-4">
            <StudentDocuments key={student.id} studentId={student.id} />
          </TabsContent>}
          {!standalone && <Link className="mt-4 block text-sm underline" to={"/students/" + student.id}>{text("Ouvrir la fiche complète", "افتح الملف الكامل")}</Link>}
        </Tabs>
  </>;

  if (standalone) return <section className="w-full max-w-4xl overflow-hidden rounded-xl border bg-card">{content}</section>;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto p-0" aria-describedby={undefined}>{content}</DialogContent>
    </Dialog>
  );
}
