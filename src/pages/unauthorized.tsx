import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function UnauthorizedPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>Unauthorized</CardTitle>
          <CardDescription>You do not have access to this page.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link to="/app">Go to dashboard</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

