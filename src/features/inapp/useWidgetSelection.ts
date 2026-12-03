import { useSuspenseQuery } from "@tanstack/react-query";
import { inappQueryKeys } from "@entities/inapp/api/queryKeys";
import { widgetSelectionStorage } from "@entities/inapp/storage/widgetSelectionStorage";

export const useWidgetSelectionSuspense = () => {
  const { data } = useSuspenseQuery({
    queryKey: inappQueryKeys.widgetSelection,
    queryFn: widgetSelectionStorage.getSelection,
    staleTime: Infinity,
  });

  return data;
};
