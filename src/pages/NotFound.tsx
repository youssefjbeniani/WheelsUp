import { useLanguage } from '@/contexts/LanguageContext';

const NotFound = () => {
  const { text } = useLanguage();

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted">
      <div className="text-center">
        <h1 className="mb-4 text-4xl font-bold">404</h1>
        <p className="mb-4 text-xl text-muted-foreground">{text('Page introuvable', 'الصفحة هاذي موش موجودة')}</p>
        <a href="/" className="text-primary underline hover:text-primary/90">
          {text('Retour à l’accueil', 'ارجع للصفحة الأولى')}
        </a>
      </div>
    </div>
  );
};

export default NotFound;
