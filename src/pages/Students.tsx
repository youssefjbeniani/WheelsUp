import { RecordPagination, recordsPerPage } from '@/components/RecordPagination';
import { errorMessage } from '@/lib/errors';
import { useDeferredValue, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { Search, Plus, Mail, Phone, MoreHorizontal, Pencil, Trash2, Eye } from "lucide-react";
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { StudentForm } from '@/components/forms/StudentForm';
import { DeleteConfirmDialog } from '@/components/DeleteConfirmDialog';
import { StudentProfileCard } from '@/components/StudentProfileCard';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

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

function getInitials(firstName: string, lastName: string) {
  return `${firstName[0] || ''}${lastName[0] || ''}`.toUpperCase();
}

const Students = () => {
  const { t, dir, language, text } = useLanguage();
  const { isAdmin } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const search = useDeferredValue(searchQuery.trim());
  const [page, setPage] = useState(0);
  const offset = page * recordsPerPage;
  const [formOpen, setFormOpen] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [studentToDelete, setStudentToDelete] = useState<Student | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileStudent, setProfileStudent] = useState<Student | null>(null);

  const { data: results, isLoading, isError, refetch } = useQuery({
    queryKey: ['students', 'records', search, page, statusFilter],
    queryFn: async ({ signal }) => {
      const { data, count, error } = await supabase.rpc('search_students', { p_query: search, p_status: statusFilter }, { count: 'exact' })
        .order('created_at', { ascending: false }).order('id')
        .range(offset, offset + recordsPerPage - 1).abortSignal(signal);
      if (error?.code === "PGRST103" && offset > 0) return { records: [], total: count ?? offset };
      if (error) throw error;
      return { records: data ?? [], total: count ?? 0 };
    },
  });

  const filteredStudents = results?.records ?? [];
  const fetchStudents = () => void queryClient.invalidateQueries({ queryKey: ['students'] });

  const handleDelete = async () => {
    if (!studentToDelete) return;
    
    try {
      const { error } = await supabase
        .from('students')
        .update({ status: 'inactive' })
        .eq('id', studentToDelete.id).select('id').single();

      if (error) throw error;

      toast({
        title: t.common.success,
        description: text('Élève désactivé', 'تأرشف ملفّ التلميذ.'),
      });
      setDeleteOpen(false);
      fetchStudents();
      void queryClient.invalidateQueries({ predicate: ({ queryKey }) => ['dashboard-stats','analytics','recent-students','student-record'].includes(String(queryKey[0])) });
    } catch (error: unknown) {
      toast({
        title: t.common.error,
        description: errorMessage(error, language),
        variant: 'destructive',
      });
    }
  };

  const openProfile = (student: Student) => {
    setProfileStudent(student);
    setProfileOpen(true);
  };


  const statusStyles: Record<string, string> = {
    active: "bg-success/10 text-success border-success/20",
    inactive: "bg-muted text-muted-foreground border-muted",
    graduated: "bg-primary/10 text-primary border-primary/20",
    suspended: "bg-destructive/10 text-destructive border-destructive/20",
  };

  const statusLabels: Record<string, string> = {
    active: t.students.statusActive,
    inactive: t.students.statusInactive,
    graduated: t.students.statusGraduated,
    suspended: t.students.statusSuspended,
  };

  if (isError) {
    return <div className="space-y-3 p-6"><p role="alert" className="text-destructive">{t.common.unavailable}</p><Button variant="outline" onClick={() => void refetch()}>{t.common.retry}</Button></div>;
  }

  return (
    <>
      <div className="admin-page" dir={dir}>
        {/* Header */}
        <div className="admin-page-header">
          <div>
            <h1 className="tracking-tight">{t.students.title}</h1>
            <p className="text-muted-foreground mt-1">
              {results ? results.total + " " + t.students.subtitle : t.common.loading}
            </p>
          </div>
          <Button className="gap-2" onClick={() => { setSelectedStudent(null); setFormOpen(true); }}>
            <Plus className="h-4 w-4" />
            {t.students.newStudent}
          </Button>
        </div>

        {/* Filters */}
        <Card className="admin-filters">
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  aria-label={t.common.search} placeholder={t.common.search + "…"}
                  className="ps-10"
                  value={searchQuery}
                  onChange={event => { setSearchQuery(event.target.value); setPage(0); }}
                />
              </div>
              <Select value={statusFilter} onValueChange={value => { setStatusFilter(value); setPage(0); }}>
                <SelectTrigger aria-label={t.common.status} className="sm:w-48"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{language === "tn" ? "كل الحالات" : "Tous les statuts"}</SelectItem>
                  {Object.entries(statusLabels).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Students Grid */}
        {isLoading ? (
          <div className="admin-empty" role="status">{t.common.loading}</div>
        ) : filteredStudents.length === 0 ? (
          <div className="admin-empty" role="status">{t.common.noData}</div>
        ) : (
          <div className="admin-record-grid">
            {filteredStudents.map((student) => (
              <Card 
                key={student.id}
                className="min-w-0"
              >
                <CardContent className="p-5">
                  <div className="mb-4 flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar className="h-10 w-10 shrink-0">
                        <AvatarFallback className="bg-primary/10 text-primary font-medium">
                          {getInitials(student.first_name, student.last_name)}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <h3 className="font-semibold [overflow-wrap:anywhere]">
                          {student.first_name} {student.last_name}
                        </h3>
                        <p className="text-sm text-muted-foreground">
                          {t.students.registeredOn} {new Date(student.registration_date).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" aria-label={t.common.actions} className="h-8 w-8">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => openProfile(student)}>
                          <Eye className="me-2 h-4 w-4" />
                          {t.common.viewProfile}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => { setSelectedStudent(student); setFormOpen(true); }}>
                          <Pencil className="me-2 h-4 w-4" />
                          {t.common.edit}
                        </DropdownMenuItem>
                        {isAdmin && (
                          <DropdownMenuItem 
                            className="text-destructive"
                            onClick={() => { setStudentToDelete(student); setDeleteOpen(true); }}
                          >
                            <Trash2 className="me-2 h-4 w-4" />
                            {t.common.archive}
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>

                  <div className="mb-4 flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className={statusStyles[student.status] || statusStyles.active}>
                      {statusLabels[student.status] || student.status}
                    </Badge>
                    <Badge variant="secondary">
                      {t.students.licenseType}: {student.license_type}
                    </Badge>
                  </div>

                  <div className="space-y-3 mb-4">
                    {student.email && (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Mail className="h-4 w-4" />
                        <bdi className="[overflow-wrap:anywhere]">{student.email}</bdi>
                      </div>
                    )}
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Phone className="h-4 w-4" />
                      <bdi dir="ltr">{student.phone}</bdi>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">{t.students.drivingProgress}</span>
                      <span className="font-medium">{student.practical_progress}%</span>
                    </div>
                    <Progress value={student.practical_progress} className="h-2" />
                  </div>

                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="mt-3 text-primary"
                    onClick={() => openProfile(student)}
                  >
                    {t.common.viewProfile}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
        <RecordPagination page={page} total={results?.total} onChange={setPage} />
      </div>

      <StudentForm
        open={formOpen}
        onOpenChange={setFormOpen}
        student={selectedStudent}
        onSuccess={fetchStudents}
      />

      <DeleteConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={t.common.archiveTitle}
        description={t.common.archiveDescription}
        confirmLabel={t.common.archive}
        onConfirm={handleDelete}
      />

      {profileStudent && (
        <StudentProfileCard
          student={profileStudent}
          open={profileOpen}
          onOpenChange={setProfileOpen}
        />
      )}
    </>
  );
};

export default Students;
