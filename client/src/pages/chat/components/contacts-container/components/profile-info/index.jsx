import { ProfileAvatar, ProfileView } from "@/components/chat/profile-view";
import { useAppStore } from "@/store";
import { LOGOUT_ROUTE } from "@/utils/constants";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@radix-ui/react-tooltip";
import { FiEdit2 } from "react-icons/fi";
import { useNavigate } from "react-router-dom";
import { LuLogOut } from "react-icons/lu";
import { apiClient } from "@/lib/api-client";

const ProfileInfo = () => {
  const navigate = useNavigate();
  const { userInfo, setUserInfo } = useAppStore();
  const logout = async ()=>{
    try {
      const response = await apiClient.post(LOGOUT_ROUTE,{},{withCredentials:true})
      if (response.status === 200) {
        navigate("/auth")
        setUserInfo(null);
      }
    } catch (error) {
      console.log({error})
    }
  }
  return (
    <div className="flex min-h-14 shrink-0 items-center justify-between gap-2 bg-[#262730] px-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <ProfileView person={userInfo}>
          <button type="button" aria-label="View my profile" title="View my profile" className="shrink-0 rounded-full">
            <ProfileAvatar person={userInfo} className="h-10 w-10 text-lg" />
          </button>
        </ProfileView>
        <div className="truncate text-sm font-semibold">
          {userInfo.firstName && userInfo.lastName
            ? `${userInfo.firstName} ${userInfo.lastName}`
            : ""}
        </div>
      </div>
      <div className="flex shrink-0 gap-3">
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger onClick={()=> navigate("/profile")}><FiEdit2 className="text-blue-500 text-xl" /></TooltipTrigger>
            <TooltipContent className="bg-black text-white p-1 rounded-md">
              <p className="text-sm">Edit Profile</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger onClick={logout}><LuLogOut className="text-red-500 text-xl" /></TooltipTrigger>
            <TooltipContent className="bg-black text-white p-1 rounded-md">
              <p className="text-sm">Log out</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    </div>
  );
};

export default ProfileInfo;
