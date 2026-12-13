import { errorMessage } from '@/lib/errors';
import { readPages } from '@/lib/readPages';
import { useState, useEffect } from 'react';
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Plus, Mail, Phone, Calendar, Star, Pencil, Trash2, MoreHorizontal } from "lucide-react";
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { InstructorForm } from '@/components/forms/InstructorForm';
import { DeleteConfirmDialog } from '@/components/DeleteConfirmDialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface Instructor {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string;
  status: string;
  specialization: string;
  license_number: string | null;
  hire_date: string | null;
}

function getInitials(firstName: string, lastName: string) {
  return `${firstName[0] || ''}${lastName[0] || ''}`.toUpperCase();
}

const Instructors = () => {
  const { t, language, text: localize } = useLanguage();
  const { isAdmin } = useAuth();
  const { toast } = useToast();
  const [instructors, setInstructors] = useState<Instructor[]>([]);
  const [isError, setIsError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [selectedInstructor, setSelectedInstructor] = useState<Instructor | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [instructorToDelete, setInstructorToDelete] = useState<Instructor | null>(null);

  const fetchInstructors = async () => {
    setIsError(false);
    try {
      const data = await readPages((from, to) => supabase
        .from('instructors')
        .select('*')
        .order('created_at', { ascending: false })
        .order('id').range(from, to));
      setInstructors(data);
    } catch (error: unknown) {
      setIsError(true);
      toast({
        title: t.common.error,
        description: errorMessage(error, language),
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInstructors();
  }, []);

  const handleDelete = async () => {
    if (!instructorToDelete) return;
    
    try {
      const { error } = await supabase
        .from('instructors')
        .update({ status: 'inactive' })
        .eq('id', instructorToDelete.id).select('id').single();

      if (error) throw error;

      toast({
        title: t.common.success,
        description: localize('Moniteur désactivé', "تأرشف ملفّ المعلّم."),
      });
      setDeleteOpen(false);
      fetchInstructors();
    } catch (error: unknown) {
      toast({
        title: t.common.error,
        description: errorMessage(error, language),
        variant: 'destructive',
      });
    }
  };

  const statusStyles: Record<string, string> = {
    active: "bg-success/10 text-success border-success/20",
    inactive: "bg-primary/10 text-primary border-primary/20",
    on_leave: "bg-muted text-muted-foreground border-muted",
  };

  const statusLabels: Record<string, string> = {
    active: language === "tn" ? "ناشط" : "Actif",
    inactive: language === "tn" ? "موش ناشط" : "Inactif",
    on_leave: t.instructors.statusOnLeave,
  };

  if (isError) {
    return <div className="space-y-3 p-6"><p role="alert" className="text-destructive">{t.common.unavailable}</p><Button variant="outline" onClick={() => void fetchInstructors()}>{t.common.retry}</Button></div>;
  }

  return (
    <>
      <div className="admin-page">
        {/* Header */}
        <div className="admin-page-header">
          <div>
            <h1 className="tracking-tight">{t.instructors.title}</h1>
            <p className="text-muted-foreground mt-1">
              {instructors.length} {t.instructors.subtitle}
            </p>
          </div>
          {isAdmin && (
            <Button className="gap-2" onClick={() => { setSelectedInstructor(null); setFormOpen(true); }}>
              <Plus className="h-4 w-4" />
              {t.instructors.newInstructor}
            </Button>
          )}
        </div>

        {/* Instructors Grid */}
        {loading ? (
          <div className="admin-empty" role="status">{t.common.loading}</div>
        ) : instructors.length === 0 ? (
          <div className="admin-empty" role="status">{t.common.noData}</div>
        ) : (
          <div className="admin-record-grid">
            {instructors.map((instructor) => (
              <Card 
                key={instructor.id} 
                
              >
                <CardContent className="p-6">
                  <div className="flex items-start gap-4">
                    <Avatar className="h-16 w-16">
                      <AvatarFallback className="bg-primary/10 text-primary text-lg font-medium">
                        {getInitials(instructor.first_name, instructor.last_name)}
                      </AvatarFallback>
                    </Avatar>
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <h3 className="font-semibold text-lg">{instructor.first_name} {instructor.last_name}</h3>
                          <div className="flex items-center gap-1 text-sm text-muted-foreground">
                            <Star className="h-4 w-4 text-accent fill-accent" />
                            <span>{t.instructors.specialization}: {instructor.specialization}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className={statusStyles[instructor.status] || statusStyles.active}>
                            {statusLabels[instructor.status] || instructor.status}
                          </Badge>
                          {isAdmin && (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" aria-label={t.common.actions} className="h-8 w-8">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => { setSelectedInstructor(instructor); setFormOpen(true); }}>
                                  <Pencil className="h-4 w-4 mr-2" />
                                  {t.common.edit}
                                </DropdownMenuItem>
                                <DropdownMenuItem 
                                  className="text-destructive"
                                  onClick={() => { setInstructorToDelete(instructor); setDeleteOpen(true); }}
                                >
                                  <Trash2 className="h-4 w-4 mr-2" />
                                  {t.common.archive}
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2 mb-4">
                        {instructor.email && (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Mail className="h-4 w-4" />
                            <span className="truncate">{instructor.email}</span>
                          </div>
                        )}
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Phone className="h-4 w-4" />
                          <span>{instructor.phone}</span>
                        </div>
                        {instructor.hire_date && (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Calendar className="h-4 w-4" />
                            <span>{t.instructors.hireDate}: {new Date(instructor.hire_date).toLocaleDateString()}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2 mt-4 pt-4 border-t">
                    <Button variant="outline" size="sm" className="flex-1 gap-2">
                      <Calendar className="h-4 w-4" />
                      {t.instructors.planning}
                    </Button>
                    <Button variant="outline" size="sm" className="flex-1 gap-2">
                      <Mail className="h-4 w-4" />
                      {t.instructors.contact}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      <InstructorForm
        open={formOpen}
        onOpenChange={setFormOpen}
        instructor={selectedInstructor}
        onSuccess={fetchInstructors}
      />

      <DeleteConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={t.common.archiveTitle}
        description={t.common.archiveDescription}
        confirmLabel={t.common.archive}
        onConfirm={handleDelete}
      />
    </>
  );
};

export default Instructors;
