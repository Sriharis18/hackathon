async function generateRequestNumber(connection) {
  const year = new Date().getFullYear();
  const [rows] = await connection.query(
    `SELECT request_number FROM requests WHERE request_number LIKE ? ORDER BY id DESC LIMIT 1`,
    [`FLW-${year}-%`]
  );
  let nextSeq = 1;
  if (rows.length > 0 && rows[0].request_number) {
    const parts = rows[0].request_number.split('-');
    const parsed = parseInt(parts[2], 10);
    if (!Number.isNaN(parsed)) {
      nextSeq = parsed + 1;
    }
  }
  return `FLW-${year}-${String(nextSeq).padStart(4, '0')}`;
}

function generatePONumber() {
  const year = new Date().getFullYear();
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `PO-${year}-${rand}`;
}

module.exports = {
  generateRequestNumber,
  generatePONumber,
};
