import { useLocalSearchParams } from "expo-router";
import { ReviewList } from "../../../components/ReviewList";

export default function ClientReviews() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ReviewList clientId={id} canReply />;
}
