import { RecordPagination, recordsPerPage } from '@/components/RecordPagination';
import { errorMessage } from '@/lib/errors';
import type { Tables, TablesUpdate } from '@/integrations/supabase/types';
import { useDeferredValue, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { 
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow 
} from "@/components/ui/table";
import { 
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription 
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { DeleteConfirmDialog } from "@/components/DeleteConfirmDialog";
import { format, parseISO } from "date-fns";
import { fr, arTN } from "date-fns/locale";
import { 
  Search, Phone, Mail, MessageSquare, 
  MoreHorizontal, Trash2
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type Lead = Tables<'leads'>;

const Leads = () => {
  const { t, language, dir, text: localize } = useLanguage();
  const text = (fr: string, tn: string) => language === "tn" ? tn : fr;
  const { isAdmin } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const search = useDeferredValue(searchQuery.trim());
  const [page, setPage] = useState(0);
  const offset = page * recordsPerPage;
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const linkedLeadId = params.get('lead') ?? '';
  const validLeadId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(linkedLeadId);
  const { data: linkedLead, isError: linkError } = useQuery({
    queryKey: ['leads', 'detail', linkedLeadId],
    enabled: validLeadId,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('leads').select('*').eq('id', linkedLeadId).abortSignal(signal).single();
      if (error) throw error;
      return data;
    },
  });
  const detailLead = selectedLead?.id === linkedLeadId || !validLeadId ? selectedLead : linkedLead;
  const closeDetails = () => {
    setDetailsOpen(false);
    setSelectedLead(null);
    if (validLeadId) {
      setParams(previous => {
        const next = new URLSearchParams(previous);
        next.delete('lead');
        return next;
      }, { replace: true });
    }
  };
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [leadToDelete, setLeadToDelete] = useState<string | null>(null);

  const { data: results, isLoading, isError, refetch } = useQuery({
    queryKey: ['leads', 'records', search, page],
    queryFn: async ({ signal }) => {
      const { data, count, error } = await supabase.rpc('search_leads', { p_query: search }, { count: 'exact' })
        .order('created_at', { ascending: false }).order('id')
        .range(offset, offset + recordsPerPage - 1).abortSignal(signal);
      if (error?.code === "PGRST103" && offset > 0) return { records: [], total: count ?? offset };
      if (error) throw error;
      return { records: data ?? [], total: count ?? 0 };
    },
  });

  const filteredLeads = results?.records ?? [];
  const { data: counts, isError: countsError } = useQuery({
    queryKey: ['leads', 'summary'],
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.rpc('lead_count_summary').abortSignal(signal).single();
      if (error) throw error;
      return data;
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: string; updates: TablesUpdate<'leads'> }) => {
      const { error } = updates.status === 'converted'
        ? await supabase.rpc('convert_enrollment', { p_lead_id: id })
        : await supabase.from('leads').update(updates).eq('id', id).select('id').single();
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      void queryClient.invalidateQueries({ queryKey: ['recent-students'] });
      void queryClient.invalidateQueries({ queryKey: ['students'] });
      void queryClient.invalidateQueries({ queryKey: ['analytics'] });
      toast({ title: localize('Succès', "تسجّل"), description: localize('Prospect mis à jour', "تبدّل مطلب الترسيم.") });
    },
    onError: (error: unknown) => {
      toast({ title: localize('Erreur', "صار مشكل"), description: errorMessage(error, language), variant: 'destructive' });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('leads').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['leads'] });
      toast({ title: localize('Succès', "تسجّل"), description: localize('Prospect supprimé', "تفسخ مطلب الترسيم.") });
      setDeleteOpen(false);
    },
    onError: (error: unknown) => {
      toast({ title: localize('Erreur', "صار مشكل"), description: errorMessage(error, language), variant: 'destructive' });
    },
  });

  const statusStyles: Record<string, string> = {
    new: "bg-primary/10 text-primary border-primary/20",
    contacted: "bg-accent/10 text-accent-foreground border-accent/20",
    converted: "bg-success/10 text-success border-success/20",
    archived: "bg-muted text-muted-foreground border-muted",
  };

  const statusLabels: Record<string, string> = {
    new: text("Nouveau","جديد"),
    contacted: text("Contacté","تكلّمنا معاه"),
    converted: text("Converti","مسجّل"),
    archived: text("Archivé","مؤرشف"),
  };

  const stats = [
    { label: text("Total","المجموع"), value: counts?.total ?? "—" },
    { label: text("Nouveaux","جدد"), value: counts?.new_count ?? "—" },
    { label: text("Convertis","مسجّلين"), value: counts?.converted ?? "—" },
  ];

  if (isError) {
    return <div className="space-y-3 p-6"><p role="alert" className="text-destructive">{t.common.unavailable}</p><Button variant="outline" onClick={() => void refetch()}>{t.common.retry}</Button></div>;
  }

  return (
    <>
      <div className="admin-page">
        {/* Header */}
        <div className="admin-page-header">
          <div>
            <h1 className="tracking-tight">
              {t.leads.title}
            </h1>
            <p className="text-muted-foreground mt-1">
              {t.leads.subtitle}
            </p>
          </div>
        </div>

        {countsError && <p role="alert" className="text-destructive">{text("Totaux indisponibles.","المجاميع ما تحمّلتش.")}</p>}
        {/* Stats */}
        <div className="admin-metrics">
          {stats.map(stat => (
            <Card key={stat.label} className="shadow-card">
              <CardContent className="p-4 flex items-center gap-4">
                <div>
                  <p className="text-2xl font-bold">{stat.value}</p>
                  <p className="text-sm text-muted-foreground">{stat.label}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Search */}
        <Card className="admin-filters">
          <CardContent className="p-4">
            <div className="relative max-w-md">
              <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                aria-label={t.common.search} placeholder={text("Rechercher un prospect…","لوّج على مترشّح…")}
                className="ps-10"
                value={searchQuery}
                onChange={event => { setSearchQuery(event.target.value); setPage(0); }}
              />
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        <Card className="shadow-card">
          <CardContent className="p-0">
            {isLoading ? (
              <p className="text-center py-8 text-muted-foreground">{text("Chargement...","يتحمّل…")}</p>
            ) : filteredLeads.length > 0 ? (
              <Table className="admin-responsive-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>{text("Nom","اللقب")}</TableHead>
                    <TableHead>{text("Contact","الاتصال")}</TableHead>
                    <TableHead>{text("Permis","البرمي")}</TableHead>
                    <TableHead>{text("Statut","الحالة")}</TableHead>
                    <TableHead>{text("Date","التاريخ")}</TableHead>
                    <TableHead>{text("Actions","العمليّات")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLeads.map((lead) => (
                    <TableRow key={lead.id} className="hover:bg-muted/50">
                      <TableCell mobileLabel={text("Nom", "اللقب")} className="font-medium">
                        {lead.first_name} {lead.last_name}
                      </TableCell>
                      <TableCell mobileLabel={text("Contact", "الاتصال")}>
                        <div className="space-y-1">
                          <div className="flex items-center gap-1 text-sm">
                            <Phone className="h-3 w-3 text-muted-foreground" />
                            <bdi dir="ltr">{lead.phone}</bdi>
                          </div>
                          {lead.email && (
                            <div className="flex items-center gap-1 text-sm text-muted-foreground">
                              <Mail className="h-3 w-3" />
                              <bdi>{lead.email}</bdi>
                            </div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell mobileLabel={text("Permis", "البرمي")}>
                        <Badge variant="secondary">{t.students.licenseType} {lead.license_type}</Badge>
                      </TableCell>
                      <TableCell mobileLabel={t.common.status}>
                        <Select
                          value={lead.status}
                          onValueChange={(value) => updateMutation.mutate({ id: lead.id, updates: { status: value } })}
                        >
                          <SelectTrigger aria-label={t.common.status} className="w-[130px]">
                            <Badge variant="outline" className={statusStyles[lead.status]}>
                              {statusLabels[lead.status]}
                            </Badge>
                          </SelectTrigger>
                          <SelectContent>
                            {Object.entries(statusLabels).map(([key, label]) => (
                              <SelectItem key={key} value={key}>{label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell mobileLabel={text("Date", "التاريخ")} className="text-muted-foreground">
                        {format(parseISO(lead.created_at), 'd MMM yyyy', { locale: language === "tn" ? arTN : fr })}
                      </TableCell>
                      <TableCell mobileLabel={t.common.actions}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label={t.common.actions} className="h-8 w-8">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => { setSelectedLead(lead); setDetailsOpen(true); }}>
                              <MessageSquare className="me-2 h-4 w-4" />
                              {text("Voir détails","شوف التفاصيل")}
                            </DropdownMenuItem>
                            {isAdmin && (
                              <DropdownMenuItem 
                                className="text-destructive"
                                onClick={() => { setLeadToDelete(lead.id); setDeleteOpen(true); }}
                              >
                                <Trash2 className="me-2 h-4 w-4" />
                                {t.common.delete}
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="text-center py-8 text-muted-foreground">{text("Aucun prospect","ما فماش مطالب")}</p>
            )}
          </CardContent>
        </Card>
        <RecordPagination page={page} total={results?.total} onChange={setPage} />
      </div>

      {/* Details Dialog */}
      <Dialog open={detailsOpen || validLeadId} onOpenChange={open => { if (!open) closeDetails(); }}>
        <DialogContent dir={dir}>
          <DialogHeader>
            <DialogTitle>{text("Détails du prospect","تفاصيل المترشح")}</DialogTitle>
            <DialogDescription>
              {detailLead?.first_name} {detailLead?.last_name}
            </DialogDescription>
          </DialogHeader>
          {validLeadId && !detailLead && <p role={linkError ? 'alert' : 'status'}>{linkError ? text('Prospect introuvable.', 'المترشّح موش موجود.') : t.common.loading}</p>}
          {detailLead && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-muted-foreground">{text("Téléphone","التيليفون")}</Label>
                  <p className="font-medium">{detailLead.phone}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">{localize("Email", "الإيميل")}</Label>
                  <p className="font-medium">{detailLead.email || '-'}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">{text("Type de permis","صنف البرمي")}</Label>
                  <p className="font-medium">{t.students.licenseType} {detailLead.license_type}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">{text("Date de demande","تاريخ الطلب")}</Label>
                  <p className="font-medium">
                    {format(parseISO(detailLead.created_at), 'd MMMM yyyy HH:mm', { locale: language === "tn" ? arTN : fr })}
                  </p>
                </div>
              </div>
              {detailLead.message && (
                <div>
                  <Label className="text-muted-foreground">{text("Message","الرسالة")}</Label>
                  <p className="mt-1 p-3 bg-muted rounded-lg text-sm">{detailLead.message}</p>
                </div>
              )}
              <div>
                <Label className="text-muted-foreground">{text("Notes internes","ملاحظات داخلية")}</Label>
                <Textarea
                  value={detailLead.notes || ''}
                  onChange={(e) => {
                    const newNotes = e.target.value;
                    setSelectedLead({ ...detailLead, notes: newNotes });
                  }}
                  onBlur={() => {
                    const original = validLeadId ? linkedLead : filteredLeads.find(lead => lead.id === detailLead.id);
                    if (original && detailLead.notes !== original.notes) {
                      updateMutation.mutate({ id: detailLead.id, updates: { notes: detailLead.notes } });
                    }
                  }}
                  placeholder={localize("Ajoutez des notes...", "زيد ملاحظات…")}
                  rows={3}
                />
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <DeleteConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onConfirm={() => leadToDelete && deleteMutation.mutate(leadToDelete)}
        isLoading={deleteMutation.isPending}
      />
    </>
  );
};

export default Leads;
