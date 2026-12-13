import { format, parseISO } from 'date-fns';
import { expenseCategories } from '@/lib/expense-categories';
import { errorMessage } from '@/lib/errors';
import { readPages } from '@/lib/readPages';
import { useState, useEffect } from 'react';
import { formatTnd, schoolDate } from "@/lib/school";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Plus, Search, Trash2, Pencil, MoreHorizontal, Receipt } from "lucide-react";
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { DeleteConfirmDialog } from '@/components/DeleteConfirmDialog';
import { ExpenseForm } from '@/components/forms/ExpenseForm';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface Expense {
  id: string;
  category: string;
  amount: number;
  expense_date: string;
  description: string | null;
  notes: string | null;
}

const categoryColors: Record<string, string> = {
  electricity: 'bg-warning/10 text-warning border-warning/25',
  water: 'bg-accent text-accent-foreground border-border',
  internet: 'bg-secondary text-secondary-foreground border-border',
  rent: 'bg-success/10 text-success border-success/25',
  other: 'bg-muted text-muted-foreground border-border',
};

const Expenses = () => {
  const { t, language, text: localize } = useLanguage();
  const labels = language === 'tn'
    ? { category: 'الصنف', description: 'الوصف', date: 'التاريخ', amount: 'المبلغ' }
    : { category: 'Catégorie', description: 'Description', date: 'Date', amount: 'Montant' };
  const { isAdmin } = useAuth();
  const { toast } = useToast();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [isError, setIsError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [expenseToDelete, setExpenseToDelete] = useState<Expense | null>(null);

  const fetchExpenses = async () => {
    setIsError(false);
    try {
      const data = await readPages((from, to) => supabase
        .from('expenses')
        .select('*')
        .order('expense_date', { ascending: false })
        .order('id').range(from, to));
      setExpenses(data);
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
    fetchExpenses();
  }, []);

  const handleDelete = async () => {
    if (!expenseToDelete) return;
    
    try {
      const { error } = await supabase
        .from('expenses')
        .delete()
        .eq('id', expenseToDelete.id);

      if (error) throw error;

      toast({
        title: t.common.success,
        description: localize('Dépense supprimée avec succès', "تفسخ المصروف."),
      });
      fetchExpenses();
    } catch (error: unknown) {
      toast({
        title: t.common.error,
        description: errorMessage(error, language),
        variant: 'destructive',
      });
    }
  };

  const categoryLabel = (category: string) => {
    const copy = expenseCategories[category];
    return copy ? localize(copy.label, copy.tn) : category;
  };
  const filteredExpenses = expenses.filter(expense =>
    expense.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    categoryLabel(expense.category).toLowerCase().includes(searchQuery.toLowerCase()) ||
    expenseCategories[expense.category]?.label.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const currentMonth = schoolDate().slice(0, 7);
  const monthlyExpenses = expenses.filter(expense => expense.expense_date.startsWith(currentMonth) && expense.expense_date <= schoolDate());
  const totalThisMonth = monthlyExpenses.reduce((sum, e) => sum + Number(e.amount), 0);
  const byCategory = monthlyExpenses.reduce((acc, e) => {
    acc[e.category] = (acc[e.category] || 0) + Number(e.amount);
    return acc;
  }, {} as Record<string, number>);

  if (isError) {
    return <div className="space-y-3 p-6"><p role="alert" className="text-destructive">{t.common.unavailable}</p><Button variant="outline" onClick={() => void fetchExpenses()}>{t.common.retry}</Button></div>;
  }

  return (
    <>
      <div className="admin-page">
        {/* Header */}
        <div className="admin-page-header">
          <div>
            <h1 className="tracking-tight">{language === "tn" ? "المصاريف" : "Dépenses internes"}</h1>
            <p className="text-muted-foreground mt-1">
              {localize("Gérez les frais de fonctionnement du bureau", "تابع مصاريف خدمة المدرسة.")}
            </p>
          </div>
          {isAdmin && (
            <Button className="gap-2" onClick={() => { setSelectedExpense(null); setFormOpen(true); }}>
              <Plus className="h-4 w-4" />
              {localize("Nouvelle dépense", "مصروف جديد")}
            </Button>
          )}
        </div>

        {/* Stats Cards */}
        <div className="admin-metrics">
          <Card className="shadow-card">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div>
                  <p className="text-sm text-muted-foreground">{localize("Total", "المجموع")}</p>
                  <p className="text-xl font-bold">{formatTnd(totalThisMonth, language)}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          {Object.entries(byCategory).map(([category, amount]) => {
            const Icon = expenseCategories[category]?.icon || Receipt;
            return (
              <Card key={category} className="shadow-card">
                <CardContent className="p-4">
                  <div className="flex items-center gap-3">
                    <div className={`rounded-lg p-2 ${categoryColors[category] ?? 'bg-muted text-muted-foreground'}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">{categoryLabel(category)}</p>
                      <p className="text-lg font-semibold">{formatTnd(amount, language)}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Filters */}
        <Card className="admin-filters">
          <CardContent className="p-4">
            <div className="relative">
              <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                aria-label={t.common.search} placeholder={language === "tn" ? "لوّج على مصروف…" : "Rechercher une dépense…"}
                className="ps-10"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </CardContent>
        </Card>

        {/* Expenses Table */}
        <Card className="shadow-card">
          <CardContent className="p-0">
            {loading ? (
              <div className="admin-empty" role="status">{t.common.loading}</div>
            ) : filteredExpenses.length === 0 ? (
              <div className="admin-empty" role="status">{t.common.noData}</div>
            ) : (
              <Table className="admin-responsive-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>{labels.category}</TableHead>
                    <TableHead>{labels.description}</TableHead>
                    <TableHead>{labels.date}</TableHead>
                    <TableHead className="admin-amount">{labels.amount}</TableHead>
                    <TableHead className="w-[50px]">{t.common.actions}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredExpenses.map((expense) => {
                    const Icon = expenseCategories[expense.category]?.icon || Receipt;
                    return (
                      <TableRow key={expense.id}>
                        <TableCell mobileLabel={labels.category}>
                          <Badge variant="outline" className={categoryColors[expense.category]}>
                            <Icon className="me-1 h-3 w-3" />
                            {categoryLabel(expense.category)}
                          </Badge>
                        </TableCell>
                        <TableCell mobileLabel={labels.description}>{expense.description || '-'}</TableCell>
                        <TableCell mobileLabel={labels.date} className="admin-date"><bdi>{format(parseISO(expense.expense_date), 'dd/MM/yyyy')}</bdi></TableCell>
                        <TableCell mobileLabel={labels.amount} className="admin-amount font-medium"><bdi>{formatTnd(Number(expense.amount), language)}</bdi></TableCell>
                        <TableCell mobileLabel={t.common.actions}>
                          {isAdmin && (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" aria-label={t.common.actions} className="h-8 w-8">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => { setSelectedExpense(expense); setFormOpen(true); }}>
                                  <Pencil className="me-2 h-4 w-4" />
                                  {t.common.edit}
                                </DropdownMenuItem>
                                <DropdownMenuItem 
                                  className="text-destructive"
                                  onClick={() => { setExpenseToDelete(expense); setDeleteOpen(true); }}
                                >
                                  <Trash2 className="me-2 h-4 w-4" />
                                  {t.common.delete}
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <ExpenseForm
        open={formOpen}
        onOpenChange={setFormOpen}
        expense={selectedExpense}
        onSuccess={fetchExpenses}
      />

      <DeleteConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onConfirm={handleDelete}
      />
    </>
  );
};

export default Expenses;
