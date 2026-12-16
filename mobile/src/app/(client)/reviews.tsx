import { useAuth } from "../../lib/auth";
import { ReviewList } from "../../components/ReviewList";

export default function ClientReviews() {
  const { user } = useAuth();
  return <ReviewList clientId={user!.clientId!} canReply={false} />;
}
