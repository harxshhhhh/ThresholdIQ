const Alert = require("../models/Alert");

exports.getAlerts=async(req,res)=>{
  try {
    const filter=req.user.role==="ADMIN" ? {} : {createdBy:req.user._id};
    const alerts=await Alert.find(filter).sort({createdAt:-1});
    return res.status(200).json({success:true,count:alerts.length,data:alerts});
  } catch(error) { return res.status(500).json({success:false,message:"Failed to retrieve alerts"}); }
};

exports.acknowledgeAlert=async(req,res)=>{
  try {
    const filter={_id:req.params.id};
    if(req.user.role!=="ADMIN") filter.createdBy=req.user._id;
    const alert=await Alert.findOne(filter);
    if(!alert) return res.status(404).json({success:false,message:"Alert not found"});
    if(alert.status!=="active") return res.status(400).json({success:false,message:"Only active alerts can be acknowledged"});
    alert.status="acknowledged"; await alert.save();
    return res.json({success:true,message:"Alert acknowledged",data:alert});
  } catch(error) { return res.status(500).json({success:false,message:"Failed to acknowledge alert"}); }
};

exports.resolveAlert=async(req,res)=>{
  try {
    const filter={_id:req.params.id};
    if(req.user.role!=="ADMIN") filter.createdBy=req.user._id;
    const alert=await Alert.findOne(filter);
    if(!alert) return res.status(404).json({success:false,message:"Alert not found"});
    if(alert.status==="resolved") return res.status(400).json({success:false,message:"Alert is already resolved"});
    alert.status="resolved"; alert.resolvedAt=new Date(); await alert.save();
    return res.json({success:true,message:"Alert resolved",data:alert});
  } catch(error) { return res.status(500).json({success:false,message:"Failed to resolve alert"}); }
};
