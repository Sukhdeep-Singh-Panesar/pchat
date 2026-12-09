import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function SessionUnavailable() {
  return (
    <div className="grid w-full max-w-[400px] gap-4">
      <Alert variant="destructive">
        <AlertTitle>PChat couldn’t verify your session</AlertTitle>
        <AlertDescription>Try again in a moment.</AlertDescription>
      </Alert>
      <form method="get">
        <Button type="submit" variant="outline">Try again</Button>
      </form>
    </div>
  );
}
