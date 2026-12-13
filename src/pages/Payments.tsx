import { RecordPagination, recordsPerPage } from '@/components/RecordPagination';
import { errorMessage } from '@/lib/errors';
import type { Tables } from '@/integrations/supabase/types';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Plus, Search, AlertCircle, CheckCircle, Edit, ReceiptText, Trash2 } from "lucide-react";
import { Link } from 'react-router-dom';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useDeferredValue, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { PaymentForm } from "@/components/forms/PaymentForm";
import { DeleteConfirmDialog } from "@/components/DeleteConfirmDialog";
import { useToast } from "@/hooks/use-toast";
import { format, parseISO } from "date-fns";
import { fr, arTN } from "date-fns/locale";
import { formatTnd, schoolDate } from "@/lib/school";

type Payment = Tables<'payment_directory'>;

const Payments = () => {
  const { t, language, text: localize } = useLanguage();
  const { isAdmin, isStaff } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const search = useDeferredValue(searchQuery.trim());
  const [page, setPage] = useState(0);
  const offset = page * recordsPerPage;
  const [formOpen, setFormOpen] = useState(false);
  const [selectedPayment, setSelectedPayment] = useState<Payment | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [paymentToDelete, setPaymentToDelete] = useState<string | null>(null);

  const { data: results, isLoading, isError, refetch } = useQuery({
    queryKey: ['payments', 'records', search, page],
    queryFn: async ({ signal }) => {
      const { data, count, error } = await supabase.rpc('search_payments', { p_query: search }, { count: 'exact' })
        .order('payment_date', { ascending: false }).order('id')
        .range(offset, offset + recordsPerPage - 1).abortSignal(signal);
      if (error?.code === "PGRST103" && offset > 0) return { records: [], total: count ?? offset };
      if (error) throw error;
      return { records: data ?? [], total: count ?? 0 };
    },
  });

  const filteredPayments = results?.records ?? [];
  const { data: summary, isError: summaryError } = useQuery({
    queryKey: ['payments', 'summary', schoolDate()],
    queryFn: async ({ signal }) => {
      const [dashboard, pending] = await Promise.all([
        supabase.rpc('dashboard_summary').abortSignal(signal).single(),
        supabase.rpc('payment_pending_summary').abortSignal(signal).single(),
      ]);
      if (dashboard.error || pending.error) throw dashboard.error || pending.error;
      return { revenue: dashboard.data.revenue, pending: pending.data.pending_amount, late: pending.data.overdue_count };
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('payments').update({ status: 'cancelled' }).eq('id', id).eq('status', 'pending').select('id').single();
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ predicate: ({ queryKey }) => ["dashboard-stats","analytics","student-history"].includes(String(queryKey[0])) });
      queryClient.invalidateQueries({ queryKey: ['payments'] });
      toast({ title: t.common.success, description: localize('Paiement annulé', "تلغى الخلاص.") });
      setDeleteDialogOpen(false);
    },
    onError: (error: unknown) => {
      toast({ title: t.common.error, description: errorMessage(error, language), variant: 'destructive' });
    },
  });

  const statusStyles: Record<string, string> = {
    completed: "bg-success/10 text-success border-success/25",
    pending: "bg-warning/10 text-warning border-warning/25",
    refunded: "bg-accent text-accent-foreground border-border",
    cancelled: "bg-destructive/10 text-destructive border-destructive/20",
  };

  const statusLabels: Record<string, string> = {
    completed: t.payments.completed,
    pending: t.payments.pending,
    refunded: t.payments.refunded,
    cancelled: t.payments.cancelled,
  };

  const methodLabels: Record<string, string> = {
    cash: t.payments.cash,
    card: t.payments.card,
    bank_transfer: t.payments.bankTransfer,
    check: t.payments.check,
  };

  const handleEdit = (payment: Payment) => {
    setSelectedPayment(payment);
    setFormOpen(true);
  };

  const handleDelete = (id: string) => {
    setPaymentToDelete(id);
    setDeleteDialogOpen(true);
  };

  const handleAdd = () => {
    setSelectedPayment(null);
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
            <h1 className="tracking-tight">{t.payments.title}</h1>
            <p className="text-muted-foreground mt-1">{t.payments.subtitle}</p>
          </div>
          {isStaff && (
            <Button className="gap-2" onClick={handleAdd}>
              <Plus className="h-4 w-4" />
              {t.payments.newPayment}
            </Button>
          )}
        </div>

        {summaryError && <p role="alert" className="text-destructive">{localize("Totaux de paiement indisponibles.", "مجاميع الخلاص ما تحمّلتش.")}</p>}
        {/* Stats */}
        <div className="admin-metrics">
          <Card className="shadow-card">
            <CardContent className="p-4 flex items-center gap-4">
              <div>
                <p className="text-2xl font-bold">{summary ? formatTnd(summary.revenue, language) : "—"}</p>
                <p className="text-sm text-muted-foreground">{t.payments.revenueThisMonth}</p>
              </div>
            </CardContent>
          </Card>
          <Card className="shadow-card">
            <CardContent className="p-4 flex items-center gap-4">
              <div>
                <p className="text-2xl font-bold">{summary ? formatTnd(summary.pending, language) : "—"}</p>
                <p className="text-sm text-muted-foreground">{t.payments.pendingAmount}</p>
              </div>
            </CardContent>
          </Card>
          <Card className="shadow-card">
            <CardContent className="p-4 flex items-center gap-4">
              <div>
                <p className="text-2xl font-bold">{summary?.late ?? "—"}</p>
                <p className="text-sm text-muted-foreground">{t.payments.latePayments}</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Search */}
        <Card className="admin-filters">
          <CardContent className="p-4">
            <div className="relative max-w-md">
              <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                aria-label={t.common.search} placeholder={t.common.search + "…"}
                className="ps-10"
                value={searchQuery}
                onChange={event => { setSearchQuery(event.target.value); setPage(0); }}
              />
            </div>
          </CardContent>
        </Card>

        {/* Payments Table */}
        <Card className="shadow-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg font-semibold">{t.payments.recentTransactions}</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-center py-8 text-muted-foreground">{t.common.loading}</p>
            ) : filteredPayments.length > 0 ? (
              <Table className="admin-responsive-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>{t.payments.student}</TableHead>
                    <TableHead>{t.payments.description}</TableHead>
                    <TableHead>{t.payments.paymentDate}</TableHead>
                    <TableHead>{t.payments.paymentType}</TableHead>
                    <TableHead className="admin-amount">{t.payments.amount}</TableHead>
                    <TableHead>{t.common.status}</TableHead>
                    <TableHead>{t.common.actions}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPayments.map((payment) => (
                    <TableRow key={payment.id} className="hover:bg-muted/50">
                      <TableCell mobileLabel={t.payments.student} className="font-medium">
                        {payment.student_first_name} {payment.student_last_name}
                      </TableCell>
                      <TableCell mobileLabel={t.payments.description} className="text-muted-foreground">{payment.description || '-'}</TableCell>
                      <TableCell mobileLabel={t.payments.paymentDate} className="admin-date"><bdi>{payment.payment_date ? format(parseISO(payment.payment_date), 'd MMM yyyy', { locale: language === 'fr' ? fr : arTN }) : '-'}</bdi></TableCell>
                      <TableCell mobileLabel={t.payments.paymentType}>{methodLabels[payment.payment_type || 'cash']}</TableCell>
                      <TableCell mobileLabel={t.payments.amount} className="admin-amount font-semibold"><bdi>{formatTnd(Number(payment.amount), language)}</bdi></TableCell>
                      <TableCell mobileLabel={t.common.status}>
                        <Badge variant="outline" className={statusStyles[payment.status || 'pending']}>
                          {payment.status === 'completed' && <CheckCircle className="h-3 w-3 me-1" />}
                          {payment.status === 'pending' && <AlertCircle className="h-3 w-3 me-1" />}
                          {statusLabels[payment.status || 'pending']}
                        </Badge>
                      </TableCell>
                      <TableCell mobileLabel={t.common.actions}>
                        <div className="flex flex-wrap gap-1">
                          {payment.status === 'completed' && (
                            <Button asChild variant="outline" size="sm" className="min-h-11">
                              <Link to={`/payments/${payment.id}/receipt`}>
                                <ReceiptText aria-hidden="true" />
                                {localize('Reçu', 'وصل')}
                              </Link>
                            </Button>
                          )}
                          {isAdmin && (
                            <Button aria-label={t.common.edit} size="icon" variant="ghost" className="size-11" onClick={() => handleEdit(payment)}>
                              <Edit className="h-4 w-4" />
                            </Button>
                          )}
                          {isAdmin && payment.status === 'pending' && (
                            <Button size="icon" variant="ghost" className="size-11 text-destructive" aria-label={t.common.cancel} onClick={() => handleDelete(payment.id)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="text-center py-8 text-muted-foreground">{t.common.noData}</p>
            )}
          </CardContent>
        </Card>
        <RecordPagination page={page} total={results?.total} onChange={setPage} />
      </div>

      <PaymentForm
        open={formOpen}
        onOpenChange={setFormOpen}
        payment={selectedPayment}
        onSuccess={() => queryClient.invalidateQueries({ queryKey: ['payments'] })}
      />

      <DeleteConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        onConfirm={() => paymentToDelete && deleteMutation.mutate(paymentToDelete)}
        confirmLabel={language === "tn" ? "أكّد الإلغاء" : "Confirmer l’annulation"}
        title={localize("Annuler le paiement", "ألغي الخلاص")}
        description={localize("Le paiement sera conservé dans l’historique avec le statut annulé.", "الخلاص يبقى في التاريخ متاع الحساب، وحالتو تولّي ملغى.")}
        isLoading={deleteMutation.isPending}
      />
    </>
  );
};

export default Payments;
