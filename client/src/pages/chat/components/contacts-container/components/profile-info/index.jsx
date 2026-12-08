import { getColor } from "@/lib/utils";
import { useAppStore } from "@/store";
import { LOGOUT_ROUTE } from "@/utils/constants";
import { Avatar, AvatarImage } from "@radix-ui/react-avatar";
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
        <div className="relative h-10 w-10 shrink-0">
          <Avatar className="h-10 w-10 rounded-full overflow-hidden bg-blue-200/50">
            {userInfo.image  && userInfo.image.path? (
              <AvatarImage
                src={userInfo.image.path}
                alt="profile"
                className="w-full h-full object-cover rounded-full"
              />
            ) : (
              <div
                className={`h-10 w-10 uppercase text-xl flex justify-center items-center rounded-full ${getColor(
                  userInfo.color
                )}`}
              >
                {userInfo.firstName
                  ? userInfo.firstName.split("").shift()
                  : userInfo.email.split("").shift()}
              </div>
            )}
          </Avatar>
        </div>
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
