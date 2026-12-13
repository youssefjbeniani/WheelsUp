import { schoolDate } from '@/lib/school';
import { errorMessage } from '@/lib/errors';
import type { Tables } from '@/integrations/supabase/types';
import { readPages } from '@/lib/readPages';
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Plus, User, Car, Edit, Trash2 } from "lucide-react";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { LessonForm } from "@/components/forms/LessonForm";
import { lessonTypeLabel } from '@/lib/training-types';
import { DeleteConfirmDialog } from "@/components/DeleteConfirmDialog";
import { useToast } from "@/hooks/use-toast";
import { format, startOfWeek, addDays, parseISO, isSameDay } from "date-fns";
import { fr, arTN } from "date-fns/locale";

type Lesson = Tables<'lessons'>;

const Schedule = () => {
  const { t, language, text: localize } = useLanguage();
  const { isAdmin, isStaff } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [currentWeek, setCurrentWeek] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [selectedLesson, setSelectedLesson] = useState<Lesson | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [lessonToDelete, setLessonToDelete] = useState<string | null>(null);

  const getWeekDates = () => {
    const today = parseISO(schoolDate());
    const monday = startOfWeek(today, { weekStartsOn: 1 });
    const adjustedMonday = addDays(monday, currentWeek * 7);
    
    return t.schedule.weekDays.map((day, index) => {
      const date = addDays(adjustedMonday, index);
      return {
        day,
        date: date.getDate(),
        month: format(date, 'MMM', { locale: language === 'fr' ? fr : arTN }),
        fullDate: format(date, 'yyyy-MM-dd'),
        isToday: isSameDay(date, today),
        dateObj: date,
      };
    });
  };

  const weekDates = getWeekDates();
  const firstDay = weekDates[0];
  const lastDay = weekDates[weekDates.length - 1];

  const { data: lessons = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['lessons', firstDay.fullDate],
    queryFn: async () => {
      const data = await readPages((from, to) => supabase
        .from('lessons')
        .select(`
          *,
          student:students(first_name, last_name),
          instructor:instructors(first_name, last_name),
          vehicle:vehicles(brand, model, license_plate)
        `)
        .gte('scheduled_date', firstDay.fullDate)
        .lte('scheduled_date', lastDay.fullDate)
        .order('scheduled_date', { ascending: true }).order('start_time')
        .order('id').range(from, to));
      return data;
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('lessons').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ predicate: ({ queryKey }) => ["dashboard-stats","analytics","upcoming-lessons","student-history"].includes(String(queryKey[0])) });
      queryClient.invalidateQueries({ queryKey: ['lessons'] });
      toast({ title: t.common.success, description: localize('Leçon supprimée', "تفسخت الحصّة.") });
      setDeleteDialogOpen(false);
    },
    onError: (error: unknown) => {
      toast({ title: t.common.error, description: errorMessage(error, language), variant: 'destructive' });
    },
  });

  const getLessonsForDate = (dateStr: string) => {
    return lessons.filter(lesson => lesson.scheduled_date === dateStr);
  };


  const statusLabels = {
    scheduled: t.schedule.scheduled,
    completed: t.schedule.completed,
    cancelled: t.schedule.cancelled,
    no_show: t.schedule.noShow,
  };

  const handleEdit = (lesson: Lesson) => {
    setSelectedLesson(lesson);
    setFormOpen(true);
  };

  const handleDelete = (id: string) => {
    setLessonToDelete(id);
    setDeleteDialogOpen(true);
  };

  const handleAdd = () => {
    setSelectedLesson(null);
    setFormOpen(true);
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
            <h1 className="tracking-tight">{t.schedule.title}</h1>
            <p className="text-muted-foreground mt-1">{t.schedule.subtitle}</p>
          </div>
          {isStaff && (
            <Button className="gap-2" onClick={handleAdd}>
              <Plus className="h-4 w-4" />
              {t.schedule.newLesson}
            </Button>
          )}
        </div>

        <div className="schedule-week">
          <Button variant="outline" size="icon"
            aria-label={language === 'tn' ? 'الجمعة اللي فاتت' : 'Semaine précédente'}
            onClick={() => setCurrentWeek(week => week - 1)}>
            <ChevronLeft className="admin-directional-icon h-4 w-4" />
          </Button>
          <div className="schedule-week-heading" aria-live="polite">
            <h2><bdi>{firstDay.date} {firstDay.month}</bdi> – <bdi>{lastDay.date} {lastDay.month}</bdi></h2>
            {currentWeek === 0 && <p>{t.schedule.thisWeek}</p>}
          </div>
          <Button variant="outline" size="icon"
            aria-label={language === 'tn' ? 'الجمعة الجاية' : 'Semaine suivante'}
            onClick={() => setCurrentWeek(week => week + 1)}>
            <ChevronRight className="admin-directional-icon h-4 w-4" />
          </Button>
        </div>

        {isLoading && <p role="status" className="text-sm text-muted-foreground">{t.common.loading}</p>}
        <ol className="schedule-timetable" aria-busy={isLoading}>
          {weekDates.map(day => {
            const dayLessons = getLessonsForDate(day.fullDate);
            return (
              <li className="schedule-day" key={day.fullDate}>
                <div className="schedule-day-heading" aria-current={day.isToday ? 'date' : undefined}>
                  <h3>{day.day}</h3>
                  <time dateTime={day.fullDate}>{day.date} {day.month}</time>
                  {day.isToday && <span className="schedule-today">{language === 'tn' ? 'اليوم' : "Aujourd’hui"}</span>}
                </div>
                {isLoading ? (
                  null
                ) : dayLessons.length ? (
                  <ul>
                    {dayLessons.map(lesson => (
                      <li className="schedule-lesson" key={lesson.id}>
                        <span className="schedule-lesson-time" dir="ltr">
                          {lesson.start_time.slice(0, 5)}–{lesson.end_time.slice(0, 5)}
                        </span>
                        <div className="schedule-lesson-details">
                          <p className="schedule-lesson-student"><bdi>{lesson.student?.first_name} {lesson.student?.last_name}</bdi></p>
                          <div className="schedule-lesson-meta">
                            {lesson.instructor && (
                              <span><User aria-hidden="true" /><bdi>{lesson.instructor.first_name} {lesson.instructor.last_name}</bdi></span>
                            )}
                            {lesson.vehicle && (
                              <span><Car aria-hidden="true" /><bdi>{lesson.vehicle.brand} {lesson.vehicle.model}</bdi></span>
                            )}
                          </div>
                          <p className="schedule-lesson-type" data-type={lesson.lesson_type ?? 'practical'}>
                            {lessonTypeLabel(lesson.lesson_type, t.schedule)}
                            <span aria-hidden="true"> · </span>
                            {statusLabels[lesson.status ?? 'scheduled']}
                          </p>
                        </div>
                        {isStaff && (
                          <div className="schedule-lesson-actions">
                            <Button size="icon" variant="ghost" aria-label={t.common.edit} onClick={() => handleEdit(lesson)}>
                              <Edit className="h-4 w-4" />
                            </Button>
                            {isAdmin && (
                              <Button size="icon" variant="ghost" className="text-destructive" aria-label={t.common.delete} onClick={() => handleDelete(lesson.id)}>
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : <p className="schedule-day-message">{t.schedule.noLessons}</p>}
              </li>
            );
          })}
        </ol>
      </div>

      <LessonForm
        open={formOpen}
        onOpenChange={setFormOpen}
        lesson={selectedLesson}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ['lessons'] })}
      />

      <DeleteConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={() => lessonToDelete && deleteMutation.mutate(lessonToDelete)}
        isLoading={deleteMutation.isPending}
      />
    </>
  );
};

export default Schedule;
