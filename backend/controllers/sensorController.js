const Device = require("../models/Device");
const Sensor = require("../models/Sensor");
const Alert = require("../models/Alert");

const calculateSeverity = (value,min,max) => {
  const span=max-min, margin=span*0.10;
  if (value < min-margin || value > max+margin) return "critical";
  if (value < min || value > max || value <= min+margin || value >= max-margin) return "warning";
  return "normal";
};

exports.receiveSensorData = async (req,res) => {
  try {
    const {deviceId,value}=req.body;
    if (typeof deviceId!=="string" || !deviceId.trim() || typeof value!=="number" || !Number.isFinite(value)) {
      return res.status(400).json({success:false,message:"deviceId and a finite numeric value are required"});
    }
    const device=await Device.findOne({deviceId:deviceId.trim()});
    if (!device) return res.status(404).json({success:false,message:"Device or threshold rule not found"});
    const severity=calculateSeverity(value,device.min,device.max);
    device.lastValue=value; device.lastSeen=new Date(); await device.save();
    const reading=await Sensor.create({deviceId:device.deviceId,value,unit:device.unit,severity,submittedBy:req.user._id});
    let alert=await Alert.findOne({deviceId:device.deviceId,createdBy:req.user._id,status:{$in:["active","acknowledged"]}});
    if (severity==="normal") {
      if (alert) { alert.status="resolved"; alert.resolvedAt=new Date(); await alert.save(); }
    } else if (alert) {
      alert.value=value; alert.severity=severity; alert.deviceName=device.name; await alert.save();
    } else {
      alert=await Alert.create({deviceId:device.deviceId,deviceName:device.name,value,unit:device.unit,severity,status:"active",createdBy:req.user._id});
    }
    return res.status(201).json({success:true,message:"Reading stored and evaluated against saved threshold",data:{reading,severity,alert}});
  } catch(error) {
    console.error("Sensor processing error:",error);
    return res.status(500).json({success:false,message:"Failed to process sensor reading"});
  }
};

exports.getSensorReadings=async(req,res)=>{
  try {
    const filter={};
    if(req.query.deviceId) filter.deviceId=req.query.deviceId;
    if(req.user.role!=="ADMIN") filter.submittedBy=req.user._id;
    const readings=await Sensor.find(filter).sort({timestamp:-1}).limit(500);
    return res.status(200).json({success:true,count:readings.length,data:readings});
  } catch(error) { return res.status(500).json({success:false,message:"Unable to retrieve sensor readings"}); }
};
