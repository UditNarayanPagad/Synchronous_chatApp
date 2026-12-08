import mongoose from "mongoose";
import User from "../models/Usermodel.js";
import Message from "../models/MessagesModel.js";

export const searchContacts = async (req, res, next) => {
    try {
      const {searchTerm} = req.body;
      if (typeof searchTerm !== "string" || searchTerm.trim().length > 120) {
        return res.status(400).send("Enter a search term of up to 120 characters");
      }
      const term = searchTerm.trim();
      if (!term) return res.json({ contacts: [] });
      const regex = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      const contacts = await User.find({
        $and: [{_id: { $ne: req.userId }},
            {$or: [{firstName: regex},{lastName: regex},{email: regex}]}
        ]
      }).select("firstName lastName email image color").limit(30)
      return res.status(200).send({contacts})
    } catch (error) {
      console.log({ error });
      return res.status(500).send("Internal server error");
    }
  };

  export const getContactsForDM = async (req, res, next) => {
    try {
      let { userId } = req;
      userId = new mongoose.Types.ObjectId(userId);
      
      const contacts = await Message.aggregate([
        {
          $match: {
            $or: [{ sender: userId }, { recipient: userId }]
          }
        },
        {
          $sort: { timeStamp: -1 }
        },
        {
          $group: {
            _id: {
              $cond: {
                if: { $eq: ["$sender", userId] },
                then: "$recipient",
                else: "$sender"
              }
            },
            lastMessageTime: { $first: "$timeStamp" },
          }
        },
        {
          $lookup: {
            from: "users",
            localField: "_id",
            foreignField: "_id",
            as: "contactInfo"
          }
        },
        {
          $unwind: "$contactInfo"
        },
        {
          $project: {
            _id: 1,
            lastMessageTime: 1,
            email: "$contactInfo.email",
            firstName: "$contactInfo.firstName",
            lastName: "$contactInfo.lastName",
            image: "$contactInfo.image",
            color: "$contactInfo.color"
          }
        },
        {
          $sort: { lastMessageTime: -1 }
        }
      ]);
  
      return res.status(200).send({ contacts });
    } catch (error) {
      console.log({ error });
      return res.status(500).send("Internal server error");
    }
  };
  

  export const getAllContacts = async (req, res, next) => {
    try {
      const users = await User.find(
        { _id: { $ne: req.userId } },
        "firstName lastName _id email"
      );
  
      const contacts = users.map((user) => ({
        label: user.firstName ? `${user.firstName} ${user.lastName}` : `${user.email}`,
        value: user._id,
      }));
  
      return res.status(200).send({ contacts });
    } catch (error) {
      console.log({ error });
      return res.status(500).send("Internal server error");
    }
  };
  
