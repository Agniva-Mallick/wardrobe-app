import { Link } from 'react-router';
import { PageHeader } from '@/components/ui/PageHeader';

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" />
      <p className="text-stone-600">
        That page doesn&apos;t exist.{' '}
        <Link to="/today" className="font-medium text-brand-700 underline underline-offset-2">
          Go to Today
        </Link>
      </p>
    </>
  );
}
