import { Link, useNavigate } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { Button } from '../components/ui/button.jsx';
import { Card } from '../components/ui/card.jsx';

export default function NotFound() {
  const navigate = useNavigate();

  return (
    <Card className="mx-auto mt-12 max-w-md overflow-hidden p-0">
      <EmptyState
        icon={Compass}
        title="Page not found"
        description="The page you were looking for does not exist."
      >
        <Button variant="outline" onClick={() => navigate(-1)}>
          Go back
        </Button>
      </EmptyState>
      <div className="border-t border-border/70 bg-muted/25 p-4 text-center text-xs text-muted-foreground">
        Or return to the{' '}
        <Link to="/" className="text-primary underline-offset-4 hover:underline">
          dashboard
        </Link>
        .
      </div>
    </Card>
  );
}
