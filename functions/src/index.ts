import { onSchedule } from "firebase-functions/v2/scheduler";
import * as admin from "firebase-admin";
import { Resend } from "resend";

admin.initializeApp();

const resend = new Resend(process.env.RESEND_API_KEY);

export const monthlyExpenseReport = onSchedule({
  schedule: "1 of month 00:00",
  timeZone: "America/Santiago",
  memory: "256MiB",
}, async (event) => {
    const db = admin.firestore();
    const now = new Date();
    
    // Get previous month dates
    const firstDayPrevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastDayPrevMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);

    console.log(`Generating reports for: ${firstDayPrevMonth.toISOString()} to ${lastDayPrevMonth.toISOString()}`);

    try {
      // 1. Get all properties
      const propertiesSnap = await db.collection("properties").get();
      
      for (const propDoc of propertiesSnap.docs) {
        const property = propDoc.data();
        const propertyId = propDoc.id;
        const allowedEmails = property.allowedEmails || [];

        if (allowedEmails.length === 0) continue;

        // 2. Process each allowed email (member)
        for (const email of allowedEmails) {
          // Find user by email
          const userQuery = await db.collection("users").where("email", "==", email.toLowerCase()).limit(1).get();
          
          if (userQuery.empty) continue;
          
          const userDoc = userQuery.docs[0];
          const userData = userDoc.data();
          const userId = userDoc.id;
          const monthlyFixedFee = userData.monthlyFixedFee || 0;

          // 3. Query bookings for this user in this property for the previous month
          const bookingsSnap = await db.collection("bookings")
            .where("propertyId", "==", propertyId)
            .where("userId", "==", userId)
            .where("status", "==", "confirmed")
            .where("startDate", ">=", admin.firestore.Timestamp.fromDate(firstDayPrevMonth))
            .where("startDate", "<=", admin.firestore.Timestamp.fromDate(lastDayPrevMonth))
            .get();

          let bookingsTotal = 0;
          const bookingsList: { start: string; end: string; cost: number }[] = [];

          bookingsSnap.forEach(bDoc => {
            const bData = bDoc.data();
            const cost = bData.totalCost || 0;
            bookingsTotal += cost;
            bookingsList.push({
              start: bData.startDate.toDate().toLocaleDateString("es-CL"),
              end: bData.endDate.toDate().toLocaleDateString("es-CL"),
              cost: cost
            });
          });

          const grandTotal = monthlyFixedFee + bookingsTotal;

          // 4. Send Email if there are expenses or if fixed fee is > 0
          if (grandTotal > 0) {
            const isTestMode = process.env.TEST_MODE === "true";
            const testRecipient = "ivan990@gmail.com";
            
            const targetEmail = isTestMode ? testRecipient : email;
            
            // If in test mode, we only want to send to the test recipient once per user found, 
            // but usually for a "test" of the whole system, the user might want to see how one or all look.
            // I'll send it to the targetEmail.
            await sendExpenseEmail(targetEmail, userData.displayName, property.name, monthlyFixedFee, bookingsList, bookingsTotal, grandTotal);
            
            // If in test mode and we've sent one, we might want to stop or continue. 
            // For now, I'll let it send all to the same test mail so they can check data.
          }
        }
      }

      return null;
    } catch (error) {
      console.error("Error generating monthly reports:", error);
      return null;
    }
  });

async function sendExpenseEmail(
  email: string, 
  userName: string, 
  propertyName: string, 
  fixedFee: number, 
  bookings: any[], 
  bookingsTotal: number, 
  grandTotal: number
) {
  const monthName = new Date(new Date().setMonth(new Date().getMonth() - 1)).toLocaleString("es-CL", { month: "long" });
  
  const htmlContent = `
    <div style="font-family: sans-serif; max-width: 600px; margin: auto; border: 1px solid #e2e8f0; border-radius: 16px; overflow: hidden; color: #1e293b;">
      <div style="background: linear-gradient(to right, #0ea5e9, #0369a1); padding: 32px; text-align: center; color: white;">
        <h1 style="margin: 0; font-size: 24px;">Resumen de Gastos</h1>
        <p style="margin: 8px 0 0; opacity: 0.9; text-transform: capitalize;">${monthName} ${new Date().getFullYear()}</p>
      </div>
      
      <div style="padding: 32px;">
        <p style="font-size: 18px; font-weight: bold; margin-bottom: 24px;">Hola, ${userName}</p>
        <p style="margin-bottom: 24px; line-height: 1.6;">Este es el resumen mensual de tus gastos para la propiedad <strong>${propertyName}</strong>.</p>
        
        <div style="background-color: #f8fafc; padding: 20px; border-radius: 12px; margin-bottom: 24px;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 12px; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px;">
            <span>Cuota Fija Mensual</span>
            <span style="font-weight: bold;">$${fixedFee.toLocaleString("es-CL")}</span>
          </div>
          
          <div style="margin-bottom: 12px;">
            <p style="margin: 0 0 8px; font-size: 14px; color: #64748b; font-weight: bold; text-transform: uppercase;">Arriendos / Reservas</p>
            ${bookings.length > 0 ? bookings.map(b => `
              <div style="display: flex; justify-content: space-between; font-size: 14px; margin-bottom: 4px;">
                <span>${b.start} al ${b.end}</span>
                <span>$${b.cost.toLocaleString("es-CL")}</span>
              </div>
            `).join("") : '<p style="margin: 0; font-size: 14px; font-style: italic;">Sin reservas este mes</p>'}
          </div>
          
          <div style="display: flex; justify-content: space-between; padding-top: 12px; border-top: 2px solid #0ea5e9; margin-top: 12px; font-size: 18px; font-weight: bold; color: #0369a1;">
            <span>TOTAL A PAGAR</span>
            <span>$${grandTotal.toLocaleString("es-CL")}</span>
          </div>
        </div>
        
        <p style="font-size: 14px; color: #64748b; text-align: center; line-height: 1.6;">
          Por favor, realiza el pago según las indicaciones de la administración de tu propiedad.
        </p>
      </div>
      
      <div style="background-color: #f1f5f9; padding: 24px; text-align: center; font-size: 12px; color: #94a3b8;">
        © ${new Date().getFullYear()} Lof App. Gestión de propiedades simplificada.
      </div>
    </div>
  `;

  try {
    await resend.emails.send({
      from: "Lof App <noreply@resend.dev>",
      to: email,
      subject: `Resumen de Gastos - ${propertyName} - ${monthName}`,
      html: htmlContent,
    });
    console.log(`Email sent successfully to ${email}`);
  } catch (error) {
    console.error(`Error sending email to ${email}:`, error);
  }
}
