// นำเข้า NextResponse จาก next/server เพื่อใช้จัดการและส่งค่า HTTP Response กลับไปยังไคลเอนต์
import { NextResponse } from "next/server";
import db from '../../lib/db'; // แก้ไขพาธชี้ไปยังโฟลเดอร์ lib/db ให้ถูกต้อง
import bcrypt from 'bcryptjs';

//================================================================================
// GET Function (/src/app/api/users/route.js)
//================================================================================
/**
 * Route Handler สำหรับ HTTP Method: GET
 * ทำหน้าที่รองรับ Request แบบ GET ที่เข้ามายัง Endpoint นี้
 */
export async function GET() {
  try {
    // พิมพ์ Log ข้อความลงในฝั่งเซิร์ฟเวอร์ (Server Console) เพื่อใช้ในการ Monitor หรือ Debug
    console.log({ success: true, message: "ดึงข้อมูลผู้ใช้สำเร็จ", status: 200 });

    // ดึงข้อมูลผู้ใช้ทั้งหมดจากตาราง tbl_users ในฐานข้อมูล
    const [rows] = await db.query('SELECT * FROM tbl_users');

    // ส่ง Response กลับไปยังฝั่ง Client ในรูปแบบ JSON
    return NextResponse.json(
      {
        success: true,
        message: "ดึงข้อมูลผู้ใช้สำเร็จ",
        total: rows.length,
        data: rows,
      },
      { status: 200 }
    );
  } catch (error) {
    // ดักจับ Error ที่อาจเกิดขึ้นระหว่างการทำงานใน try block
    return NextResponse.json(
      {
        success: false,
        message: "เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์",
        error: error instanceof Error ? error.message : "Internal Server Error",
      },
      { status: 500 }
    );
  }
}

//================================================================================
// POST Function (/src/app/api/users/route.js)
//================================================================================
 
//ติดตั้ง npm install bcryptjs
// Handler สำหรับรับคำขอแบบ POST (เช่น การสมัครสมาชิกหรือเพิ่มข้อมูลผู้ใช้ใหม่)
export async function POST(req) {
  try {
    // แปลงข้อมูล JSON ที่ส่งมากับ Request body เป็น JavaScript object
    const body = await req.json();

    // ดึงค่าฟิลด์ที่ต้องการใช้งานจาก body และตั้งค่า default ของ status เป็น 'active' หากไม่ได้ส่งมา
    const {
      firstname,
      fullname,
      lastname,
      username,
      password,
      status = 'active',
    } = body;

    // ตรวจสอบความครบถ้วนของข้อมูลบังคับ (คอลัมน์เหล่านี้ใน tbl_users กำหนดเป็น NOT NULL ไม่มีค่าเริ่มต้น)
    if (!firstname || !fullname || !lastname || !username || !password) {
      return NextResponse.json(
        {
          error:
            'กรุณากรอกข้อมูลให้ครบถ้วน (firstname, fullname, lastname, username, password)',
        },
        { status: 400 } // Bad Request: ข้อมูลจากฝั่ง client ไม่ครบหรือไม่ถูกต้อง
      );
    }

    // ค้นหาในฐานข้อมูลเพื่อเช็กว่า username นี้มีอยู่ในระบบแล้วหรือยัง
    const [existing] = await db.query(
      'SELECT id FROM tbl_users WHERE username = ? LIMIT 1',
      [username.trim()] // ใช้ .trim() เพื่อตัดช่องว่างหน้า-หลังออก
    );

    // หากพบข้อมูลเดิม แสดงว่า username ซ้ำ ให้ตอบกลับด้วยสถานะ 409 Conflict
    if (existing.length > 0) {
      return NextResponse.json(
        { error: 'Username นี้ถูกใช้งานแล้ว' },
        { status: 409 }
      );
    }

    // แฮชรหัสผ่านด้วย bcrypt (salt rounds = 10) เพื่อไม่เก็บรหัสผ่านแบบ plain text ในฐานข้อมูล
    const hashedPassword = await bcrypt.hash(password, 10);

    // บันทึกข้อมูลผู้ใช้ใหม่ลงตาราง tbl_users โดยใช้ parameterized query (?) ป้องกัน SQL Injection
    const [result] = await db.query(
      `INSERT INTO tbl_users (firstname, fullname, lastname, username, password, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        firstname.trim(),
        fullname.trim(),
        lastname.trim(),
        username.trim(),
        hashedPassword,
        status.trim(),
      ]
    );

    // ส่งผลลัพธ์กลับเมื่อเพิ่มข้อมูลสำเร็จ พร้อมรหัส id ที่เพิ่งถูกสร้าง (201 Created)
    return NextResponse.json(
      {
        status: 'ok',
        message: 'เพิ่มข้อมูลผู้ใช้สำเร็จ',
        id: result.insertId,
        data: {
          id: result.insertId,
          firstname: firstname.trim(),
          fullname: fullname.trim(),
          lastname: lastname.trim(),
          username: username.trim(),
          status: status.trim(),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    // บันทึก error ไว้ดูใน server log เพื่อช่วยดีบัก
    console.error('Database insert error:', err);

    // กรณีฐานข้อมูลฟ้องว่าข้อมูลซ้ำ เช่น มี UNIQUE index ที่คอลัมน์ username
    if (err.code === 'ER_DUP_ENTRY') {
      return NextResponse.json(
        { error: 'ข้อมูลซ้ำในระบบ' },
        { status: 409 }
      );
    }

    // กรณีเกิดข้อผิดพลาดอื่น ๆ จากฐานข้อมูลหรือระบบ ให้ตอบกลับ 500 Internal Server Error
    return NextResponse.json(
      { error: 'Database error', details: err.message },
      { status: 500 }
    );
  }
}