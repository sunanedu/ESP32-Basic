const brokerUrl = "wss://broker.emqx.io:8084/mqtt";
const form = document.querySelector("#connection-form");
const groupInput = document.querySelector("#group-id");
const connectButton = document.querySelector("#connect");
const disconnectButton = document.querySelector("#disconnect");
const brokerStatus = document.querySelector("#broker-status");
const ledState = document.querySelector("#led-state");
const commandButtons = document.querySelectorAll("[data-command]");

let client = null;
let commandTopic = "";

function enableCommands(enabled) {
  commandButtons.forEach((button) => {
    button.disabled = !enabled;
  });
}

function sendCommand(command) {
  if (client?.connected) {
    ledState.textContent = "รอสถานะจากบอร์ด…";
    client.publish(commandTopic, command);
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (client) return;
  if (!window.mqtt) {
    brokerStatus.textContent = "โหลด MQTT.js ไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วรีเฟรช";
    return;
  }

  const baseTopic = "esp32-basic/" + groupInput.value + "/led/";
  const stateTopic = baseTopic + "state";
  commandTopic = baseTopic + "set";
  groupInput.disabled = true;
  connectButton.disabled = true;
  disconnectButton.disabled = false;
  brokerStatus.textContent = "กำลังเชื่อมต่อ…";
  ledState.textContent = "ยังไม่มีข้อมูล";

  const connection = mqtt.connect(brokerUrl, {
    reconnectPeriod: 2500,
    connectTimeout: 8000,
    resubscribe: false,
  });
  client = connection;

  connection.on("connect", () => {
    connection.subscribe(stateTopic, (error) => {
      if (client !== connection || !connection.connected) return;
      if (error) {
        brokerStatus.textContent = "ฟัง topic ไม่สำเร็จ";
        return;
      }
      brokerStatus.textContent = "เชื่อมต่อแล้ว";
      enableCommands(true);
      sendCommand("STATUS");
    });
  });

  connection.on("message", (topic, payload) => {
    if (client !== connection || topic !== stateTopic) return;
    const state = payload.toString();
    if (state === "ON") ledState.textContent = "เปิดอยู่";
    if (state === "OFF") ledState.textContent = "ปิดอยู่";
  });

  connection.on("close", () => {
    if (client !== connection) return;
    brokerStatus.textContent = "การเชื่อมต่อขาด กำลังลองใหม่…";
    ledState.textContent = "ยังไม่มีข้อมูล";
    enableCommands(false);
  });

  connection.on("error", () => {
    if (client !== connection) return;
    brokerStatus.textContent = "เชื่อมต่อ MQTT ไม่สำเร็จ";
  });
});

disconnectButton.addEventListener("click", () => {
  const connection = client;
  client = null;
  connection?.end(true);
  groupInput.disabled = false;
  connectButton.disabled = false;
  disconnectButton.disabled = true;
  brokerStatus.textContent = "ยังไม่เชื่อมต่อ";
  ledState.textContent = "ยังไม่มีข้อมูล";
  enableCommands(false);
});

commandButtons.forEach((button) => {
  button.addEventListener("click", () => sendCommand(button.dataset.command));
});
