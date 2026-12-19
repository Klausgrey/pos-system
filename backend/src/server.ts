import app from "./app";
import "dotenv/config";

const PORT = 4000;
app.listen(PORT, () => {
	console.log("server running at port 4000");
});
