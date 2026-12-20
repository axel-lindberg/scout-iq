/** The signed-in user's profile row (public.profiles): for now just the saved FPL team ID. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "../../lib/supabase";
import { useAuth } from "./session";

interface Profile {
  fpl_team_id: number | null;
}

const profileKey = (userId: string) => ["profile", userId] as const;

export function useProfile() {
  const auth = useAuth();
  const userId = auth.status === "signed-in" ? auth.session.user.id : null;
  return useQuery({
    queryKey: profileKey(userId ?? ""),
    enabled: supabase !== null && userId !== null,
    queryFn: async (): Promise<Profile | null> => {
      if (!supabase || !userId) return null;
      const { data, error } = await supabase.from("profiles").select("fpl_team_id").eq("id", userId).maybeSingle();
      if (error) throw new Error(error.message);
      return data ?? null;
    },
    staleTime: Infinity,
  });
}

export function useSaveFplTeamId() {
  const auth = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (fplTeamId: number | null) => {
      if (!supabase || auth.status !== "signed-in") return;
      const id = auth.session.user.id;
      const { error } = await supabase.from("profiles").upsert({ id, fpl_team_id: fplTeamId });
      if (error) throw new Error(error.message);
      const saved: Profile = { fpl_team_id: fplTeamId };
      queryClient.setQueryData(profileKey(id), saved);
    },
  });
}
