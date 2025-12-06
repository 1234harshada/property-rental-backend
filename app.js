
const express = require("express");
const mongoose = require("mongoose");
const bodyParser = require("body-parser");

const app = express();
app.use(bodyParser.json());

mongoose.connect("mongodb+srv://Harshada12:HARSHADA123KH@cluster0.ps8smfh.mongodb.net/property_rental_platform",
)
.then(() => console.log("MongoDB connected"))
.catch(err => console.log(err));

const userSchema = new mongoose.Schema({
  name: String,
  email: String,
  role: { type: String, enum: ["owner", "customer"] }
});
const User = mongoose.model("User", userSchema);

const propertySchema = new mongoose.Schema({
  title: String,
  location: String,
  pricePerNight: Number,
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  amenities: [String],
  createdAt: { type: Date, default: Date.now }
});
const Property = mongoose.model("Property", propertySchema);

const bookingSchema = new mongoose.Schema({
  propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property" },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  startDate: Date,
  endDate: Date,
  totalPrice: Number,
  status: { type: String, enum: ["booked","cancelled"], default: "booked" }
});
const Booking = mongoose.model("Booking", bookingSchema);

app.get("/create-sample-data", async (req,res)=>{
  await User.deleteMany();
  await Property.deleteMany();
  await Booking.deleteMany();

  const owner1 = await User.create({name:"Ram", email:"Ram@example.com", role:"owner"});
  const owner2 = await User.create({name:"Sakshi", email:"sakshi@example.com", role:"owner"});
  const customer1 = await User.create({name:"Rohan", email:"rohan@example.com", role:"customer"});
  const customer2 = await User.create({name:"Amay", email:"amay@example.com", role:"customer"});

  const prop1 = await Property.create({
    title:"Sunset Villa", location:"Goa", pricePerNight:5000, ownerId:owner1._id, amenities:["SunriseView","SwimmingPool"]
  });
  const prop2 = await Property.create({
    title:"LakeSide Cottage", location:"Manali", pricePerNight:3000, ownerId:owner2._id, amenities:["FastInternet","parking"]
  });

  const booking1 = await Booking.create({
    propertyId:prop1._id, userId:customer1._id, startDate:"2025-12-10", endDate:"2025-12-12", totalPrice:10000
  });
  const booking2 = await Booking.create({
    propertyId:prop2._id, userId:customer2._id, startDate:"2025-12-15", endDate:"2025-12-18", totalPrice:9000
  });

  res.send("Sample data created");
});

app.post("/properties/create", async (req,res)=>{
  const { title, location, pricePerNight, ownerId, amenities } = req.body;
  const owner = await User.findById(ownerId);
  if(!owner || owner.role!=="owner") return res.status(403).json({error:"Only owners can add property"});
  const property = await Property.create({ title, location, pricePerNight, ownerId, amenities });
  res.json(property);
});

app.post("/bookings/create", async (req,res)=>{
  const { propertyId, userId, startDate, endDate } = req.body;
  const user = await User.findById(userId);
  if(!user || user.role!=="customer") return res.status(403).json({error:"Only customers can book property"});
  const property = await Property.findById(propertyId);
  if(!property) return res.status(404).json({error:"Property not found"});

  const nights = Math.ceil((new Date(endDate)-new Date(startDate))/(1000*60*60*24));
  const totalPrice = nights * property.pricePerNight;

  const booking = await Booking.create({ propertyId, userId, startDate, endDate, totalPrice });
  res.json(booking);
});

app.get("/owner/:ownerId/bookings", async (req,res)=>{
  const { ownerId } = req.params;
  const bookings = await Booking.aggregate([
    { $lookup: { from:"properties", localField:"propertyId", foreignField:"_id", as:"property" } },
    { $unwind:"$property" },
    { $match:{ "property.ownerId": mongoose.Types.ObjectId(ownerId) } },
    { $lookup: { from:"users", localField:"userId", foreignField:"_id", as:"customer" } },
    { $unwind:"$customer" },
    { $group:{
        _id:"$propertyId",
        propertyTitle:{ $first:"$property.title" },
        totalBookings:{ $sum:1 },
        totalRevenue:{ $sum:"$totalPrice" },
        customers:{ $addToSet:"$customer.name" }
    }},
    { $sort:{ totalRevenue:-1 } }
  ]);
  res.json(bookings);
});


app.get("/properties/top", async (req,res)=>{
  const topProps = await Booking.aggregate([
    { $match:{status:"booked"} },
    { $group:{
        _id:"$propertyId",
        numberOfBookings:{ $sum:1 },
        totalRevenue:{ $sum:"$totalPrice" }
    }},
    { $sort:{ totalRevenue:-1 } },
    { $limit:5 },
    { $lookup:{ from:"properties", localField:"_id", foreignField:"_id", as:"property" }},
    { $unwind:"$property" },
    { $lookup:{ from:"users", localField:"property.ownerId", foreignField:"_id", as:"owner" }},
    { $unwind:"$owner" },
    { $project:{ title:"$property.title", ownerName:"$owner.name", numberOfBookings:1, totalRevenue:1 } }
  ]);
  res.json(topProps);
});

app.get("/properties", async (req,res)=>{
  const { location, minPrice, maxPrice, amenities } = req.query;
  const query = {};
  if(location) query.location={ $regex: location, $options:"i" };
  if(minPrice || maxPrice) query.pricePerNight={};
  if(minPrice) query.pricePerNight.$gte=parseFloat(minPrice);
  if(maxPrice) query.pricePerNight.$lte=parseFloat(maxPrice);
  if(amenities) query.amenities={$all: amenities.split(",")};
  const properties = await Property.find(query);
  res.json(properties);
});

app.listen(3000,()=>console.log("Server running on port 3000 "));