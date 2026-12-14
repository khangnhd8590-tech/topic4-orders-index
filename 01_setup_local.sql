IF DB_ID(N'OrderIndexDemo_Local') IS NULL
    CREATE DATABASE OrderIndexDemo_Local;
GO

USE OrderIndexDemo_Local;
GO

IF OBJECT_ID(N'dbo.Orders', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Orders (
        OrderID INT IDENTITY(1,1) PRIMARY KEY,
        CustomerID INT NOT NULL,
        CreatedAt DATETIME2 NOT NULL,
        Status NVARCHAR(30) NOT NULL,
        TotalAmount DECIMAL(12,2) NOT NULL
    );

    INSERT INTO dbo.Orders (CustomerID, CreatedAt, Status, TotalAmount)
    VALUES
        (1, '2026-12-15T09:00:00', N'Pending', 250000),
        (1, '2026-12-16T13:30:00', N'Confirmed', 480000),
        (2, '2026-12-16T10:00:00', N'Pending', 150000);
END;

SELECT * FROM dbo.Orders;